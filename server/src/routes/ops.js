import { Router } from "express";
import { checkDate, validDates } from "../agent/dates.js";
import { clock, deskReplies, nudge, startConversation } from "../agent/orchestrator.js";
import { maskPhone } from "../agent/pii.js";
import { promisesMoney } from "../agent/replies.js";
import { brandConfig, config } from "../config.js";
import { HttpError, liveUpdates, pilotTenant, pilotTms, text } from "../http.js";
import { insights, metrics } from "../metrics.js";
import { Conversation } from "../models/Conversation.js";
import { Shipment } from "../models/Shipment.js";
import { Write } from "../models/Write.js";
import { poll, sync } from "../scheduler.js";
import { freshCtx, lockKey, store, withLock } from "../store.js";
import { writeBack } from "../writeback.js";

/** Everything the desk console uses. */
export const opsRoutes = Router();

// The browser sends the saved password by itself, so other sites could try to post here.
// They cannot add a custom header, which makes this check enough to stop them.
opsRoutes.use((req, res, next) => {
  if (req.method === "POST" && req.headers["x-ops"] !== "1") throw new HttpError(403, "Missing X-Ops header");
  next();
});

const PAGE = 50;
const SLOTS = ["morning", "afternoon", "evening"];
const ACTIONS = ["reattempt", "address", "prepaid", "rto"];
const LANGUAGES = ["en", "hinglish", "hi", "ta"];

// ---------- overview ----------
opsRoutes.get("/live", (req, res) => liveUpdates(req, res, () => true));

opsRoutes.get("/summary", async (req, res) => {
  res.json({
    metrics: await metrics(pilotTenant()),
    sync,
    connected: Boolean(config.tmsApiKey),
    llm: config.llmEnabled ? config.model : null,
    brands: (await Shipment.distinct("brand")).sort(),
  });
});

opsRoutes.get("/insights", async (req, res) => res.json(await insights(pilotTenant())));

opsRoutes.post("/sync", (req, res) => {
  poll(); // runs in the background
  res.status(202).json({ ok: true });
});

// ---------- inbox ----------
const STATUS_FILTER = {
  contacted: {},
  attention: { needs_desk: true },
  waiting: { status: "waiting", mode: "agent" },
  resolved: { status: "resolved", mode: "agent" },
  closed: { status: "closed", mode: "agent" },
  opted_out: { status: "opted_out" },
};
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

opsRoutes.get("/shipments", async (req, res) => {
  const { status = "contacted", source = "pilot", q, brand, reason, lang } = req.query;
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const search = q ? new RegExp(escapeRegex(String(q)), "i") : null;
  const filter = {};
  if (brand) filter.brand = String(brand);
  if (reason) filter.reason = String(reason);

  if (status === "queued") {
    Object.assign(filter, { tenant: pilotTenant(), open: true, contacted: false });
    if (search) filter.$or = [{ awb: search }, { "data.customer.name": search }];
    const [total, found] = await Promise.all([
      Shipment.countDocuments(filter),
      Shipment.find(filter).sort({ attempted_at: -1 }).skip(offset).limit(PAGE).lean(),
    ]);
    const rows = found.map((s) => ({
      awb: s.awb,
      brand: s.brand,
      reason: s.reason,
      name: s.data.customer.name,
      conv: null,
    }));
    return res.json({ total, rows });
  }

  Object.assign(filter, STATUS_FILTER[status] ?? {});
  if (source === "eval") filter.source = "eval";
  else Object.assign(filter, { tenant: pilotTenant(), latest: true, source: { $ne: "eval" } });
  if (lang) filter.lang = String(lang);
  if (search) filter.$or = [{ awb: search }, { name: search }];
  const [total, found] = await Promise.all([
    Conversation.countDocuments(filter),
    Conversation.find(filter).sort({ needs_desk: -1, last_at: -1 }).skip(offset).limit(PAGE).lean(),
  ]);
  const rows = found.map((c) => ({
    awb: c.awb,
    brand: c.brand,
    reason: c.reason,
    name: c.name,
    conv: {
      id: c._id,
      status: c.mode === "human" ? "human" : c.status,
      lang: c.lang,
      last: c.last_text,
      replied: Boolean(c.first_reply_at),
    },
  }));
  res.json({ total, rows });
});

opsRoutes.post("/start", async (req, res) => {
  const tms = pilotTms();
  const awb = text(req.body.awb, "awb", 60);
  const known = (await store.shipment(tms.tenant, awb)) ?? undefined;
  const { conv } = await startConversation(tms, awb, "pilot", known);
  res.status(201).json({ id: conv.id });
});

opsRoutes.post("/test-ndr", async (req, res) => {
  const tms = pilotTms();
  const ndr = await tms.request("POST", "/v1/sandbox/ndr", {
    body: {
      reason_code: text(req.body.reason_code, "reason_code", 40),
      language: text(req.body.language, "language", 10),
      customer_name: "Test Customer",
    },
    deadlineMs: 20_000,
  });
  if (!ndr.awb) throw new HttpError(502, "The TMS did not return an AWB");
  const { conv } = await startConversation(tms, ndr.awb, "test");
  res.status(201).json({ id: conv.id });
});

// ---------- brand settings ----------
opsRoutes.get("/brands", async (req, res) => {
  const names = (await Shipment.distinct("brand")).sort();
  res.json({ brands: names.map((brand) => ({ brand, ...brandConfig(brand) })) });
});

opsRoutes.post("/brands", async (req, res) => {
  const { brand, tone, allowed_actions, languages } = req.body;
  if (!(await Shipment.exists({ brand: String(brand) }))) throw new HttpError(404, "Unknown brand");
  const pick = (chosen, allowed) => allowed.filter((x) => Array.isArray(chosen) && chosen.includes(x));
  const settings = {
    tone: tone === "formal" ? "formal" : "friendly",
    allowed_actions: pick(allowed_actions, ACTIONS),
    languages: pick(languages, LANGUAGES),
  };
  if (!settings.languages.length) throw new HttpError(422, "Keep at least one language");
  if (!settings.allowed_actions.length) throw new HttpError(422, "Keep at least one action");
  await store.saveBrand(brand, settings);
  res.json({ brand, ...settings });
});

// ---------- one conversation ----------
opsRoutes.param("id", async (req, res, next, id) => {
  req.conv = await store.conv(id);
  next(req.conv ? undefined : new HttpError(404, "Conversation not found"));
});

opsRoutes.get("/conversations/:id", async (req, res) => {
  const c = req.conv;
  const [ndr, messages, events, writes] = await Promise.all([
    store.shipment(c.tenant, c.awb),
    store.messages(c.id),
    store.events(c.tenant, c.awb),
    Write.find({ tenant: c.tenant, ndr_id: c.ndr_id }, "action status tries error at done_at").lean(),
  ]);
  const customer = { name: ndr.customer.name, phone: maskPhone(ndr.customer.phone) };
  res.json({
    conv: c,
    shipment: { ...ndr, customer },
    messages,
    events,
    writes,
    dates: validDates(clock.now()),
    quick_replies: deskReplies(c, ndr),
  });
});

opsRoutes.post("/conversations/:id/remind", async (req, res) => {
  res.json({ result: await nudge(req.conv.id, true) });
});

/** Runs a desk action on a conversation, one at a time, unless the customer opted out. */
const deskAction = (action) => async (req, res) => {
  await withLock(lockKey(req.conv), async () => {
    const c = await store.conv(req.conv.id);
    const ndr = await store.shipment(c.tenant, c.awb);
    if (c.status === "opted_out" || (await store.optedOut(c.tenant, store.optKey(c.source, ndr))))
      throw new HttpError(409, "This customer opted out. No one may message them again.");
    await action(c, req.body, (type, detail) => store.event(c.tenant, c.awb, c.id, type, detail));
    await store.save(c);
  });
  res.json({ ok: true });
};

opsRoutes.post(
  "/conversations/:id/takeover",
  deskAction(async (c, body, event) => {
    c.mode = "human";
    c.ctx.pending = [];
    await event("ops.takeover");
  }),
);

opsRoutes.post(
  "/conversations/:id/release",
  deskAction(async (c, body, event) => {
    c.mode = "agent";
    c.handoff_reason = null;
    if (c.status === "needs_ops") c.status = "waiting";
    if (c.status === "waiting") c.ctx = { ...freshCtx(), ask: "schedule" };
    await event("ops.released");
  }),
);

opsRoutes.post(
  "/conversations/:id/reply",
  deskAction(async (c, body) => {
    const message = text(body.text, "text");
    if (c.mode !== "human") throw new HttpError(409, "Take over the conversation first");
    if (promisesMoney(message))
      throw new HttpError(
        422,
        "Not sent. This reads like a promise of a refund, a discount or free delivery, and we cannot offer those.",
      );
    await store.message(c, "ops", message);
  }),
);

opsRoutes.post(
  "/conversations/:id/call",
  deskAction(async (c, body, event) => {
    c.ringing = true;
    await event("call.ringing");
  }),
);

opsRoutes.post(
  "/conversations/:id/book",
  deskAction(async (c, { action, date, slot }, event) => {
    let change = { type: "rto", reason: "Confirmed by NDR desk" };
    if (action !== "rto") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !SLOTS.includes(slot))
        throw new HttpError(400, "Choose a date and a slot");
      const problem = checkDate(date, slot, clock.now());
      if (problem)
        throw new HttpError(
          422,
          problem === "slot_passed" ? "That time has already passed today" : "That date is not allowed",
        );
      change = { type: "reattempt", date, slot };
    }
    const result = await writeBack(c, change);
    if (result.status === "conflict") {
      const { date: d = "another date", slot: s = "" } = result.existing;
      throw new HttpError(409, `Already booked for ${d} ${s}. A second booking would penalise the courier.`);
    }
    if (result.status === "rejected") throw new HttpError(422, `The TMS rejected this (${result.code})`);
    await event("ops.booked", { action: change.type });
    if (result.status === "ok")
      Object.assign(c, {
        status: "resolved",
        mode: "agent",
        outcome: change.type,
        resolved_at: Date.now(),
        ctx: { ...freshCtx(), ask: "done" },
      });
  }),
);
