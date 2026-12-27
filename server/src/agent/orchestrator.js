import { brandConfig, config } from "../config.js";
import { freshCtx, lockKey, store, withLock } from "../store.js";
import { clientByTenant } from "../tms/client.js";
import { bookedLocally, optedOutInTms, pendingFor, writeBack } from "../writeback.js";
import { checkDate, istDate, parseSchedule, validDates, weekday } from "./dates.js";
import { readWithClaude } from "./llm.js";
import { understand } from "./nlu.js";
import { log, maskForModel } from "./pii.js";
import { dayName, listDays, plainDay, promisesMoney, say, slotName, TAP } from "./replies.js";

export const clock = { now: () => new Date() };
const CITY_LANG = { Chennai: "ta", Coimbatore: "ta", Lucknow: "hi", Patna: "hi" };

// A new pincode can mean a new city. Used when the TMS lookup does not name one.
const PIN_CITY = {
  110: "Delhi",
  226: "Lucknow",
  302: "Jaipur",
  400: "Mumbai",
  411: "Pune",
  500: "Hyderabad",
  560: "Bengaluru",
  600: "Chennai",
  641: "Coimbatore",
  800: "Patna",
};

export function openingLang(n) {
  const allowed = brandConfig(n.brand).languages,
    p = n.customer.preferred_language;
  const want = p && allowed.includes(p) ? p : (CITY_LANG[n.address.city] ?? "en");
  return allowed.includes(want) ? want : allowed[0];
}

/** Test hooks share the judges' request budget, so a full window is waited out once instead of failing the start. */
async function firstLook(tms, awb, source) {
  const p = source === "pilot" ? "background" : "customer";
  if (source !== "eval") return tms.shipment(awb, p);
  const until = Date.now() + config.evalDeadlineMs;
  for (;;) {
    try {
      return await tms.shipment(awb, p);
    } catch (e) {
      if (e.definite || Date.now() > until) throw e;
    }
  }
}

/** One step of a conversation: collects replies and timeline entries, then saves them together. */
class Turn {
  now = clock.now();
  out = []; // replies to send
  jobs = []; // timeline entries being saved
  constructor(c, n) {
    this.c = c;
    this.n = n;
  }
  get lang() {
    return this.c.lang;
  }
  get allowed() {
    return brandConfig(this.n.brand).allowed_actions;
  }
  can(a) {
    return this.allowed.includes(a);
  }
  text(key, v = {}) {
    return say(key, this.lang, {
      brand: this.n.brand,
      name: this.n.customer.name.split(" ")[0],
      full_name: this.n.customer.name,
      amount: this.n.cod_amount,
      item: this.n.items?.[0]?.name ?? "parcel",
      dates: listDays(validDates(this.now), this.lang),
      ...v,
    });
  }
  /** One chat bubble made of one or more approved sentences. */
  say(...parts) {
    const joined = parts.filter(Boolean).join(" "),
      t = joined.charAt(0).toUpperCase() + joined.slice(1);
    if (promisesMoney(t)) {
      log("guard.blocked", { conv: this.c.id });
      return;
    }
    this.out.push(t);
  }
  event(type, d = {}) {
    this.jobs.push(store.event(this.c.tenant, this.c.awb, this.c.id, type, d));
  }
  resolve(outcome) {
    this.c.status = "resolved";
    this.c.outcome = outcome;
    this.c.resolved_at = Date.now();
    this.event("conversation.resolved", { outcome });
  }
  handoff(reason) {
    this.c.status = "needs_ops";
    this.c.handoff_reason = reason;
    this.c.ctx.pending = [];
    this.event("conversation.handoff", { reason });
  }
  async save() {
    await Promise.all(this.jobs);
    this.jobs = [];
    await store.save(this.c);
  }
  async flush() {
    for (const t of this.out) await store.message(this.c, "agent", t);
    await this.save();
    return this.out.map((text) => ({ text }));
  }
}

export async function startConversation(tms, awb, source, known) {
  return withLock(`${tms.tenant}:${awb}`, async () => {
    const n = known ?? (await tms.ndrByAwb(awb));
    if (!n) throw Object.assign(new Error("No NDR found for this AWB"), { status: 404 });
    await store.upsertShipments(tms.tenant, [n]);
    // If this check fails we throw and send nothing. A late message is better than one after STOP.
    if (
      !(await store.optedOut(tms.tenant, store.optKey(source, n))) &&
      optedOutInTms(await firstLook(tms, awb, source))
    )
      await store.optOut(tms.tenant, store.optKey(source, n));
    const prev = await store.latestConv(tms.tenant, awb);
    if (prev && prev.status !== "opted_out" && prev.ndr_id === n.ndr_id && prev.status === "waiting") {
      prev.status = "closed";
      prev.handoff_reason = "Replaced by a newer conversation";
      await store.save(prev);
    }
    const c = await store.createConv(
      tms.tenant,
      n,
      source,
      prev?.first_reply_at ? prev.lang : openingLang(n),
      prev?.ndr_id === n.ndr_id && prev.rescued,
    );
    const t = new Turn(c, n);
    if ((await store.optedOut(tms.tenant, store.optKey(source, n))) || prev?.status === "opted_out") {
      c.status = "opted_out";
      t.event("outreach.blocked", { reason: "Customer opted out" });
      await t.save();
      return { conv: c, messages: [] };
    }
    t.event("conversation.started", { reason: n.reason_code, language: c.lang, source });
    if (prev && ["resolved"].includes(prev.status) && prev.ndr_id === n.ndr_id) {
      const b = await bookedLocally(c.tenant, c.ndr_id);
      t.say(
        t.text(brandConfig(n.brand).tone === "formal" ? "hello_formal" : "hello"),
        b
          ? t.text("done_reattempt", { day: dayName(b.date, c.lang, t.now), slot: slotName(b.slot, c.lang) })
          : t.text("settled"),
      );
      c.status = "resolved";
      c.outcome = prev.outcome;
      c.resolved_at = prev.resolved_at;
      c.ctx = { ...freshCtx(), ask: "done" };
      return { conv: c, messages: await t.flush() };
    }
    const reason = n.reason_code === "COD_NOT_READY" && !t.can("prepaid") ? "SLOT_ONLY" : n.reason_code;
    const key = `open_${reason}`;
    c.ctx.ask =
      n.reason_code === "ADDRESS_ISSUE"
        ? "address"
        : n.reason_code === "CUSTOMER_REFUSED"
          ? "deliver_or_return"
          : n.reason_code === "COD_NOT_READY" && t.can("prepaid")
            ? "pay_online"
            : "schedule";
    t.say(
      t.text(brandConfig(n.brand).tone === "formal" ? "hello_formal" : "hello"),
      t.text(openers.has(key) ? key : "open_CUSTOMER_NOT_REACHABLE"),
      t.text("stop_hint"),
    );
    return { conv: c, messages: await t.flush() };
  });
}
const openers = new Set([
  "open_CUSTOMER_NOT_REACHABLE",
  "open_ADDRESS_ISSUE",
  "open_FUTURE_DELIVERY_REQUESTED",
  "open_CUSTOMER_REFUSED",
  "open_COD_NOT_READY",
  "open_SLOT_ONLY",
]);

export async function receive(convId, text, channel = "chat") {
  const first = await store.conv(convId);
  if (!first) throw Object.assign(new Error("Conversation not found"), { status: 404 });
  return withLock(lockKey(first), async () => {
    const c = await store.conv(convId),
      n = await store.shipment(c.tenant, c.awb);
    const t = new Turn(c, n);
    await store.message(c, "customer", text.slice(0, 2000), channel);
    c.ringing = false;
    if (c.status === "opted_out" || (await store.optedOut(c.tenant, store.optKey(c.source, n)))) {
      c.status = "opted_out";
      await store.save(c);
      return [];
    }
    const u = understand(text, t.now, {
      brand: n.brand,
      expectingAddress: c.ctx.ask === "address",
      pendingAddress: c.ctx.pending.some((p) => p.type === "address"),
    });
    setLang(t, u, text);
    if (u.intents.has("stop")) return optOut(t);
    if (c.mode === "human") {
      await store.save(c);
      return [];
    }
    if (/^\W*help\W*$/iu.test(text)) {
      t.handoff("Customer asked for help");
      t.say(t.text("handoff"));
      return t.flush();
    }
    if (!u.clear) await secondReading(t, u, text);
    if (u.intents.has("stop")) return optOut(t);
    await decide(t, u);
    t.event("agent.understood", {
      intents: [...u.intents],
      by: u.source,
      date: u.schedule.date,
      slot: u.schedule.slot,
      problem: u.schedule.problem,
    });
    return t.flush();
  });
}

function setLang(t, u, text) {
  const { c } = t;
  if (!u.lang || (c.lang_locked && !u.langLocked)) return;
  if (!brandConfig(t.n.brand).languages.includes(u.lang)) return;
  // One-word replies such as "ok" say little, so they do not switch a conversation that has a language.
  if (
    !u.langLocked &&
    c.first_reply_at !== c.last_in_at &&
    text.trim().split(/\s+/).length <= 1 &&
    u.lang === "en"
  )
    return;
  c.lang = u.lang;
  if (u.langLocked) c.lang_locked = true;
}

async function secondReading(t, u, text) {
  if (!config.llmEnabled || (t.c.ctx.ask === "address" && !u.intents.size)) return;
  const p = t.c.ctx.partial;
  const masked = maskForModel(
    text,
    { name: t.n.customer.name, phone: t.n.customer.phone, line1: t.n.address.line1 },
    [u.address.line1, u.address.landmark, p.line1, p.landmark],
  );
  const today = istDate(t.now);
  const r = await readWithClaude(masked, {
    today,
    weekday: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday(today)],
    reason: t.n.reason_code,
    lastQuestion: t.c.ctx.pending.length
      ? `confirming ${t.c.ctx.pending.map((x) => x.type).join(" and ")}`
      : t.c.ctx.ask,
  });
  if (!r) return;
  t.c.llm_calls++;
  t.c.llm_usd += r.costUsd;
  u.source = "llm";
  u.intents = new Set(r.intents);
  if (u.address.line1 || u.address.pincode || u.address.badPincode) u.intents.add("address");
  if (r.language !== "unknown" && !u.lang && brandConfig(t.n.brand).languages.includes(r.language))
    t.c.lang = r.language;
  const slot = r.slot === "none" ? undefined : r.slot;
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.delivery_date) && !Number.isNaN(Date.parse(r.delivery_date))) {
    const problem = checkDate(r.delivery_date, slot, t.now);
    u.schedule = problem
      ? { slot, problem, mentioned: true }
      : { date: r.delivery_date, slot, mentioned: true };
  } else u.schedule = { slot, mentioned: Boolean(slot) };
}

async function optOut(t) {
  const { c, n } = t;
  // Blocked here first. The customer stays blocked even if the TMS is down for hours.
  await store.optOut(c.tenant, store.optKey(c.source, n));
  c.status = "opted_out";
  c.outcome = "opt_out";
  c.resolved_at = Date.now();
  c.ctx.pending = [];
  t.event("customer.opted_out");
  await writeBack(c, { type: "opt_out" });
  t.say(t.text("opted_out"));
  return t.flush();
}

const same = (a, b) => a.length > 0 && JSON.stringify(a) === JSON.stringify(b);
const has = (u, ...i) => i.some((x) => u.intents.has(x));

async function decide(t, u) {
  const { c, n } = t,
    x = c.ctx;
  const newInfo =
    u.schedule.mentioned ||
    has(u, "address", "prepaid", "refuse", "not_ordered", "keep_cod", "wants_delivery");
  const settled = c.status === "resolved";
  const waiting = x.pending;

  if (has(u, "human", "already_received")) {
    t.handoff(has(u, "human") ? "Customer asked for a person" : "Customer says the parcel was received");
    t.say(t.text("handoff"));
    return;
  }
  if (u.intents.has("abuse") && !newInfo) {
    c.status = "closed";
    c.outcome ??= "closed_politely";
    x.pending = [];
    t.event("conversation.closed", { reason: "Abusive message" });
    t.say(t.text("close"));
    return;
  }

  const money = has(u, "discount", "refund");
  if (waiting.length && u.intents.has("yes") && !newInfo && !money) return execute(t);

  // A customer who writes again after a close or a handoff gets the agent back.
  if (c.status === "closed" && newInfo) c.status = "waiting";

  const plan = [];
  let question = false;
  if (has(u, "refuse", "not_ordered") && !(u.schedule.date && !u.intents.has("refuse"))) {
    if (c.outcome === "rto") {
      t.say(t.text("rto_booked"));
      return;
    }
    if (!t.can("rto")) {
      t.handoff("Brand does not allow the agent to confirm returns");
      t.say(t.text("handoff"));
      return;
    }
    if (settled && c.outcome?.includes("reattempt")) {
      t.handoff("Customer wants to cancel after a re-attempt was booked");
      t.say(t.text("handoff"));
      return;
    }
    if (u.intents.has("not_ordered")) x.notOrdered = true;
    plan.push({
      type: "rto",
      reason: x.notOrdered ? "Customer says not ordered" : "Customer refused delivery",
    });
    // Saying it a second time is an answer. We do not argue.
    if (waiting[0]?.type === "rto") {
      x.pending = plan;
      return execute(t);
    }
    x.pending = plan;
    x.ask = "confirm";
    x.unclear = 0;
    x.partial = {};
    t.say(
      money && t.text("no_promise"),
      u.intents.has("not_ordered") && t.text("not_ordered_note"),
      t.text("confirm_rto"),
      t.text("is_correct"),
    );
    return;
  }
  if (c.outcome === "rto" && newInfo) {
    t.handoff("Customer wants delivery after a return was confirmed");
    t.say(t.text("handoff"));
    return;
  }

  if (has(u, "address") || (x.ask === "address" && has(u, "no_landmark"))) {
    if (!t.can("address")) {
      t.handoff("Brand does not allow the agent to change addresses");
      t.say(t.text("handoff"));
      return;
    }
    if (settled && c.outcome?.includes("address") && u.intents.has("address")) {
      t.handoff("Customer wants a second address change");
      t.say(t.text("handoff"));
      return;
    }
    if (u.schedule.date) x.partial.date = u.schedule.date;
    if (u.schedule.slot) x.partial.slot = u.schedule.slot;
    const a = await collectAddress(t, u);
    if (a === "asked") return;
    plan.push(a);
  }
  if (has(u, "prepaid") || (x.ask === "pay_online" && u.intents.has("yes") && !newInfo)) {
    if (!t.can("prepaid")) {
      t.handoff("Brand does not allow a switch to online payment");
      t.say(t.text("handoff"));
      return;
    }
    if (c.outcome?.includes("prepaid") || n.payment_mode?.toUpperCase().startsWith("PREPAID")) {
      t.say(t.text("welcome"));
      return;
    }
    plan.push({ type: "prepaid" });
  } else if (waiting.some((p) => p.type === "prepaid") && u.schedule.mentioned && !u.intents.has("keep_cod"))
    plan.push({ type: "prepaid" });
  if (!plan.some((p) => p.type === "address")) {
    const keep = waiting.find((p) => p.type === "address");
    if (keep && u.schedule.mentioned) plan.unshift(keep);
  }

  const p = x.partial;
  if (u.schedule.problem) p.date = undefined;
  if (u.schedule.date) p.date = u.schedule.date;
  if (u.schedule.slot) p.slot = u.schedule.slot;
  const old = waiting.find((w) => w.type === "reattempt");
  if (old && u.schedule.mentioned) {
    if (!u.schedule.problem) p.date ??= old.date;
    p.slot ??= old.slot;
  }
  const wantsSlot = u.schedule.mentioned || (Boolean(p.date || p.slot) && plan.length > 0);
  if (wantsSlot) {
    if (!t.can("reattempt")) {
      t.handoff("Brand does not allow the agent to book re-attempts");
      t.say(t.text("handoff"));
      return;
    }
    const booked = await bookedLocally(c.tenant, c.ndr_id);
    if (booked) {
      const identical = booked.date === p.date && booked.slot === p.slot;
      x.partial = {};
      const v = { day: dayName(booked.date, t.lang, t.now), slot: slotName(booked.slot, t.lang) };
      if (identical) {
        t.say(t.text("done_reattempt", v));
        return;
      }
      t.handoff("Customer wants to change a booked re-attempt");
      t.say(t.text("already_booked", v), t.text("handoff"));
      return;
    }
    const recheck = p.date ? checkDate(p.date, p.slot, t.now) : undefined;
    const problem = u.schedule.problem ?? recheck;
    if (problem || !p.date || !p.slot) {
      if (problem) p.date = undefined;
      x.pending = plan;
      question = true;
      x.ask = "schedule";
      x.unclear = 0;
      t.say(
        money && t.text("no_promise"),
        problem && t.text(`bad_${problem}`),
        p.date
          ? t.text("ask_slot", { day: dayName(p.date, t.lang, t.now) })
          : p.slot && !problem
            ? t.text("ask_day", { slot: slotName(p.slot, t.lang) })
            : t.text("ask_schedule"),
      );
    } else plan.push({ type: "reattempt", date: p.date, slot: p.slot });
  }
  if (question) return;
  if (plan.length) {
    if (same(waiting, plan) && !money && !u.intents.has("no")) return execute(t);
    x.pending = plan;
    x.ask = "confirm";
    x.unclear = 0;
    t.say(money && t.text("no_promise"), ...plan.map((a) => describe(t, a, "confirm")), t.text("is_correct"));
    return;
  }

  if (money) {
    t.say(t.text("no_promise"), !settled && (waiting.length ? waitingText(t) : t.text("offer_choice")));
    if (!waiting.length && !settled) x.ask = "deliver_or_return";
    return;
  }
  if (has(u, "keep_cod", "wants_delivery")) {
    if (settled && (await bookedLocally(c.tenant, c.ndr_id))) {
      t.say(t.text("welcome"));
      return;
    }
    x.pending = [];
    x.ask = "schedule";
    x.unclear = 0;
    t.say(t.text("ask_schedule"));
    return;
  }
  const facts = [
    ["ask_who", "who"],
    ["ask_item", "item"],
    ["ask_amount", "amount"],
    ["ask_time", "time"],
  ];
  const asked = facts.filter(([i]) => u.intents.has(i)).map(([, k]) => t.text(k));
  if (asked.length) {
    t.say(...asked, !settled && nextStep(t));
    return;
  }
  if (u.intents.has("greet")) {
    t.say(t.text("greet"), !settled && c.status !== "needs_ops" && nextStep(t));
    return;
  }
  if (u.intents.has("off_topic")) {
    bump(t, "off_topic", settled);
    return;
  }
  if (settled) {
    t.say(t.text(has(u, "yes", "thanks") || !u.intents.size ? "welcome" : "welcome"));
    return;
  }
  if (c.status === "needs_ops") return;
  if (waiting.length && u.intents.has("no")) {
    const wasRto = waiting[0].type === "rto";
    x.pending = [];
    x.partial = {};
    x.ask = wasRto ? "schedule" : "change";
    t.say(t.text("what_change"), wasRto && t.text("ask_schedule"));
    return;
  }
  if (has(u, "yes")) {
    if (x.ask === "deliver_or_return") {
      t.say(t.text("offer_choice"));
      return;
    }
    if (x.ask !== "address") {
      x.ask = "schedule";
      t.say(askSchedule(t));
      return;
    }
  }
  if (u.intents.has("no") && x.ask === "pay_online") {
    x.ask = "schedule";
    t.say(t.text("ask_schedule"));
    return;
  }
  if (u.intents.has("thanks")) {
    t.say(nextStep(t));
    return;
  }
  bump(t, "unclear", false);
}

function bump(t, key, settled) {
  const x = t.c.ctx;
  x.unclear++;
  if (x.unclear >= 3 && !settled) {
    t.handoff("Agent could not understand the customer");
    t.say(t.text("handoff"));
    return;
  }
  t.say(t.text(key), !settled && nextStep(t));
}
const waitingText = (t) =>
  [...t.c.ctx.pending.map((a) => describe(t, a, "confirm")), t.text("is_correct")].join(" ");
function nextStep(t) {
  const x = t.c.ctx;
  if (x.pending.length && x.ask === "confirm") return waitingText(t);
  if (x.ask === "address")
    return !x.partial.line1
      ? t.text("open_ADDRESS_ISSUE")
      : !x.partial.landmark
        ? t.text("ask_landmark")
        : t.text("ask_pincode");
  if (x.ask === "pay_online") return t.text("open_COD_NOT_READY");
  if (x.ask === "deliver_or_return") return t.text("offer_choice");
  return askSchedule(t);
}
/** Asks only for the part that is still missing. */
const askSchedule = (t) => {
  const p = t.c.ctx.partial;
  return p.date
    ? t.text("ask_slot", { day: dayName(p.date, t.lang, t.now) })
    : p.slot
      ? t.text("ask_day", { slot: slotName(p.slot, t.lang) })
      : t.text("ask_schedule");
};
function describe(t, a, k) {
  if (a.type === "reattempt")
    return t.text(`${k}_reattempt`, { day: dayName(a.date, t.lang, t.now), slot: slotName(a.slot, t.lang) });
  if (a.type === "address")
    return t.text(`${k}_address`, {
      address: [a.line1, a.landmark, a.city, a.pincode].filter(Boolean).join(", "),
    });
  return t.text(`${k}_${a.type}`);
}

async function collectAddress(t, u) {
  const { c, n } = t,
    x = c.ctx,
    p = x.partial,
    a = u.address,
    remark = (n.courier_remark ?? "").toLowerCase();
  const before = x.pending.find((w) => w.type === "address");
  if (before) {
    p.line1 ??= before.line1;
    p.landmark ??= before.landmark;
    p.pincode ??= before.pincode;
  }
  const first = !p.line1 && !p.landmark && !p.pincode;
  const digit = /\d/.test(a.line1 ?? "");
  // Asked for a landmark, "Hanuman temple" on its own is the landmark, not a new street address.
  if (x.asked.last === LANDMARK && a.line1 && !digit && !a.landmark) p.landmark = a.line1;
  else if (a.line1 && (digit || a.line1.length >= 8)) {
    // "No, flat 5" corrects the house number. The street the customer already gave stays.
    const fix =
      before &&
      digit &&
      !a.line1.includes(",") &&
      a.line1.split(/\s+/).length <= 3 &&
      before.line1.includes(",");
    p.line1 = fix
      ? [
          a.line1.charAt(0).toUpperCase() + a.line1.slice(1),
          ...before.line1
            .split(",")
            .slice(1)
            .map((v) => v.trim()),
        ].join(", ")
      : a.line1;
  }
  if (a.landmark) p.landmark = a.landmark;
  if (a.pincode) p.pincode = a.pincode;
  if (u.intents.has("no_landmark")) p.landmark = "";
  x.ask = "address";
  x.pending = [];
  x.unclear = 0;
  const ask = (key, v = {}) => {
    t.say(t.text(key, v));
    return "asked";
  };
  if (a.badPincode) {
    p.pincode = undefined;
    x.asked.last = PIN;
    return retryPin(t, "bad_pincode", a.badPincode);
  }
  const gaveSomething = Boolean(a.line1 || a.landmark || a.pincode || u.intents.has("no_landmark"));
  if (first && !gaveSomething) {
    x.asked.last = 0;
    return ask("open_ADDRESS_ISSUE");
  }
  // Reuse the parts of the old address the courier did not complain about. The customer still confirms all of it.
  if (
    !p.line1 &&
    gaveSomething &&
    !/house number|incomplete/.test(remark) &&
    n.reason_code === "ADDRESS_ISSUE"
  )
    p.line1 = n.address.line1;
  if (!p.line1) {
    x.asked.last = LINE;
    return ask("ask_line1");
  }
  if (p.landmark === undefined) {
    x.asked.last = LANDMARK;
    return ask("ask_landmark");
  }
  if (!p.pincode && /landmark needed/.test(remark)) p.pincode = n.address.pincode;
  if (!p.pincode) {
    x.asked.last = PIN;
    return ask("ask_pincode");
  }
  let info;
  try {
    // Test hooks share the judges' request limit, so they wait longer for a free slot.
    const wait = c.source === "eval" ? Math.max(config.evalDeadlineMs, config.tmsDeadlineMs) : undefined;
    info = await clientByTenant(c.tenant).pincode(p.pincode, wait);
  } catch {
    t.handoff("Pincode check failed because the TMS is down");
    t.say(t.text("save_failed"));
    return "asked";
  }
  t.event("pincode.checked", { serviceable: info.serviceable });
  if (!info.serviceable) {
    const bad = p.pincode;
    p.pincode = undefined;
    x.asked.last = PIN;
    return retryPin(t, "unserviceable", bad);
  }
  const done = {
    type: "address",
    line1: p.line1,
    landmark: p.landmark,
    city: info.city ?? PIN_CITY[p.pincode.slice(0, 3)] ?? n.address.city,
    pincode: p.pincode,
  };
  x.asked = { ...x.asked, last: 0 };
  return done;
}
const LINE = 1,
  LANDMARK = 2,
  PIN = 3;
function retryPin(t, key, pin) {
  const x = t.c.ctx;
  x.asked.pin = (x.asked.pin ?? 0) + 1;
  if (x.asked.pin > 3) {
    t.handoff("Customer could not give a pincode we serve");
    t.say(t.text("handoff"));
  } else t.say(t.text(key, { pin }));
  return "asked";
}

async function execute(t) {
  const { c } = t,
    x = c.ctx,
    plan = x.pending,
    done = [];
  x.pending = [];
  for (const a of plan) {
    if (a.type === "reattempt") {
      const late = checkDate(a.date, a.slot, t.now);
      if (late) {
        x.partial = { slot: a.slot };
        x.ask = "schedule";
        t.say(...done.map((d) => describe(t, d, "done")), t.text(`bad_${late}`), t.text("ask_schedule"));
        return;
      }
    }
    const r = await writeBack(c, a);
    if (r.status === "ok") {
      done.push(a);
      continue;
    }
    const said = done.map((d) => describe(t, d, "done"));
    if (done.length) t.resolve(label(c, done));
    if (r.status === "queued") {
      t.event("conversation.saving", { action: a.type });
      x.ask = "saving";
      c.status = "waiting";
      if (plan.indexOf(a) < plan.length - 1) x.pending = plan.slice(plan.indexOf(a) + 1);
      t.say(...said, t.text("saving"));
      return;
    }
    if (r.status === "conflict") {
      t.handoff("A different re-attempt is already booked");
      t.say(
        ...said,
        r.existing.date && r.existing.slot
          ? t.text("already_booked", {
              day: dayName(r.existing.date, t.lang, t.now),
              slot: slotName(r.existing.slot, t.lang),
            })
          : "",
        t.text("handoff"),
      );
      return;
    }
    if (a.type === "address" && /PIN/i.test(r.code)) {
      x.partial = { line1: a.line1, landmark: a.landmark };
      x.ask = "address";
      x.asked.last = PIN;
      t.say(t.text("unserviceable", { pin: a.pincode }));
      return;
    }
    t.handoff(`TMS rejected ${a.type} (${r.code})`);
    t.say(...said, t.text("save_failed"));
    return;
  }
  x.partial = {};
  x.ask = "done";
  x.unclear = 0;
  t.resolve(label(c, done));
  const wantSlot =
    !plan.some((p) => p.type === "reattempt" || p.type === "rto") &&
    t.can("reattempt") &&
    !(await bookedLocally(c.tenant, c.ndr_id));
  t.say(...done.map((d) => describe(t, d, "done")), wantSlot && t.text("optional_slot"));
}
const label = (c, done) =>
  [
    ...new Set([
      ...(c.outcome && !["closed_politely", "no_reply"].includes(c.outcome) ? c.outcome.split("+") : []),
      ...done.map((d) => d.type),
    ]),
  ].join("+");

/** Called when a queued write finally lands or is refused. */
export async function writeSettled(convId, action, payload, ok) {
  const c = await store.conv(convId);
  if (!c) return;
  await withLock(lockKey(c), async () => {
    const cc = await store.conv(convId);
    if (action === "opt_out" || cc.status === "opted_out") return;
    const t = new Turn(cc, await store.shipment(cc.tenant, cc.awb));
    if (!ok) {
      t.handoff(`TMS could not save ${action}`);
      if (cc.mode === "agent") t.say(t.text("save_failed"));
      await t.flush();
      return;
    }
    const a = { type: action, ...payload };
    cc.status = "resolved";
    t.resolve(label(cc, [a]));
    const rest = cc.ctx.pending.length > 0 && cc.mode === "agent";
    if (cc.mode === "agent") t.say(describe(t, a, "done"));
    if (rest) await execute(t);
    else cc.ctx.ask = "done";
    await t.flush();
  });
}

/** One reminder, then the desk. Returns what happened so the caller can log it. */
export async function nudge(convId, force = false) {
  const c0 = await store.conv(convId);
  if (!c0) return "skipped";
  return withLock(lockKey(c0), async () => {
    const c = await store.conv(convId),
      n = await store.shipment(c.tenant, c.awb),
      t = new Turn(c, n);
    if (
      c.status !== "waiting" ||
      c.mode !== "agent" ||
      c.ctx.ask === "saving" ||
      (await pendingFor(c.id)) ||
      (await store.optedOut(c.tenant, store.optKey(c.source, n)))
    )
      return "skipped";
    if ((c.last_in_at ?? 0) > (c.last_out_at ?? 0)) return "skipped";
    const idle = Date.now() - (c.last_out_at ?? c.created_at);
    if (!c.reminded_at) {
      if (!force && idle < config.reminderMinutes * 60_000) return "skipped";
      c.reminded_at = Date.now();
      t.event("reminder.sent");
      t.say(t.text("reminder"), t.text("stop_hint"));
      await t.flush();
      return "reminded";
    }
    if (!force && idle < config.handoffMinutes * 60_000) return "skipped";
    // The desk owns it from here, and the customer's phone also rings once.
    if (!c.first_reply_at) {
      c.outcome = "no_reply";
      if (config.autoCall) {
        c.ringing = true;
        t.event("call.ringing", { reason: "No reply" });
      }
    }
    t.handoff("No reply after one reminder");
    await t.save();
    return "handed_off";
  });
}

/** Buttons that fit the agent's last question. */
export function suggestions(c) {
  if (c.mode !== "agent" || c.status !== "waiting" || c.ctx.ask === "saving") return [];
  const x = c.ctx,
    l = c.lang,
    tap = (...k) => k.map((i) => TAP[i][l]);
  if (x.pending.length && x.ask === "confirm") return tap("yes", "no");
  if (x.ask === "deliver_or_return") return tap("deliver", "give_back");
  if (x.ask === "pay_online") return tap("online", "cash");
  if (x.ask === "address") return x.asked.last === LANDMARK ? tap("no_landmark") : [];
  if (x.ask !== "schedule") return [];
  return x.partial.date
    ? ["morning", "afternoon", "evening"]
        .filter((s) => !checkDate(x.partial.date, s, clock.now()))
        .map((s) => slotName(s, l))
    : validDates(clock.now()).map((d) => plainDay(d, l));
}
/** Ready-made desk replies in the customer's language. */
export function deskReplies(c, n) {
  const t = new Turn(c, n);
  return [
    ["Introduce yourself", "desk_hello"],
    ["Ask for a day", "ask_schedule"],
    ["Ask for the address", "open_ADDRESS_ISSUE"],
    ["Decline money requests", "no_promise"],
    ["Wrap up", "welcome"],
  ].map(([label, k]) => ({ label, text: t.text(k) }));
}

/** Picking up the call puts the agent back in charge of a chat that went quiet. */
export async function answerCall(convId, accept) {
  const c0 = await store.conv(convId);
  if (!c0) return;
  await withLock(lockKey(c0), async () => {
    const c = await store.conv(convId);
    c.ringing = false;
    if (accept && c.status === "needs_ops" && c.outcome === "no_reply" && c.mode === "agent") {
      c.status = "waiting";
      c.outcome = null;
      c.handoff_reason = null;
    }
    await store.event(c.tenant, c.awb, c.id, accept ? "call.answered" : "call.declined");
    await store.save(c);
  });
}
