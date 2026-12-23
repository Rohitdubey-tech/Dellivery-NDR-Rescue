import { config } from "./config.js";
import { createHash } from "node:crypto";
import { Conversation } from "./models/Conversation.js";
import { Write } from "./models/Write.js";
import { store } from "./store.js";
import { clientByTenant, TmsError } from "./tms/client.js";
import { log } from "./agent/pii.js";

const ROUTE = {
  reattempt: "reattempt",
  address: "address",
  prepaid: "payment-mode",
  rto: "rto",
  opt_out: "opt-out",
};

const bodyOf = (a) => {
  switch (a.type) {
    case "reattempt":
      return { date: a.date, slot: a.slot, note: "Customer confirmed on chat" };
    case "address":
      return { line1: a.line1, landmark: a.landmark, city: a.city, pincode: a.pincode };
    case "prepaid":
      return { mode: "prepaid" };
    case "rto":
      return { reason: a.reason };
    case "opt_out":
      return {};
  }
};
/** Same shipment failure + same change = same key, in this process, after a restart, or on another server. */
export const idemKey = (ndrId, action, body) =>
  `ndr-${ndrId}-${action}-${createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16)}`;

/** The re-attempt already recorded for this failure, or null. */
export async function bookedLocally(tenant, ndrId) {
  const booked = await Write.findOne({ tenant, ndr_id: ndrId, action: "reattempt", active: true }).lean();
  return booked?.payload ?? null;
}

/** A re-attempt booked in the TMS by us or by anyone else. */
export function bookedInTms(ship, attemptedAt) {
  const direct = ship?.reattempt ?? ship?.scheduled_reattempt ?? ship?.next_attempt;
  if (direct?.date) return { date: direct.date, slot: direct.slot };
  const tl = ship?.timeline ?? ship?.events ?? [];
  for (const e of [...tl].reverse()) {
    if (!/re-?attempt/i.test(String(e.type ?? e.event ?? e.status ?? e.action ?? ""))) continue;
    if (attemptedAt && e.at && Date.parse(e.at) < Date.parse(attemptedAt)) continue;
    // The TMS writes this as text: "2026-12-28 evening: note".
    const m = String(e.detail ?? "").match(/(\d{4}-\d{2}-\d{2})\s+(morning|afternoon|evening)/);
    if (m) return { date: m[1], slot: m[2] };
  }
  return null;
}

/** The TMS is the lasting record of opt-outs, since our own database can be lost. */
export const optedOutInTms = (ship) =>
  Boolean(ship?.opted_out ?? ship?.opt_out ?? ship?.customer?.opted_out ?? false) ||
  (ship?.timeline ?? ship?.events ?? []).some((e) =>
    /opt(?:ed)?[-_ ]?out/i.test(String(e.type ?? e.event ?? e.status ?? e.action ?? "")),
  );

const differs = (booked, wanted) => booked.date !== wanted.date || booked.slot !== wanted.slot;

/**
 * Saves one change in the TMS, at most once.
 * Returns { status }: "ok", "queued" (no clear answer yet), "rejected" or "conflict" (another slot is booked).
 */
export async function writeBack(c, a, priority = "customer") {
  const body = bodyOf(a);
  const key = idemKey(c.ndr_id, a.type, body);
  const tms = clientByTenant(c.tenant);
  const old = await Write.findById(key).lean();
  if (old?.status === "ok") return { status: "ok", replay: true };

  if (a.type === "reattempt") {
    const booked = await bookedLocally(c.tenant, c.ndr_id);
    if (booked && differs(booked, a)) return { status: "conflict", existing: booked };
    if (!old && tms) {
      // Our ledger may be new, or the desk may have booked by hand, so ask the TMS first.
      try {
        const ndr = await store.shipment(c.tenant, c.awb);
        const seen = bookedInTms(await tms.shipment(c.awb, priority, 300_000), ndr?.attempted_at);
        if (seen && differs(seen, a)) return { status: "conflict", existing: seen };
      } catch (e) {
        log("tms.precheck_skipped", { awb: c.awb, code: e.code });
      }
    }
  }

  // Recorded before the call. If we crash mid-request, the retry reuses this key.
  const now = Date.now();
  try {
    await Write.updateOne(
      { _id: key },
      {
        $set: { status: "pending", active: true, error: null, next_at: now + 120_000 },
        $setOnInsert: {
          tenant: c.tenant,
          awb: c.awb,
          ndr_id: c.ndr_id,
          conv_id: c.id,
          action: a.type,
          payload: body,
          at: now,
        },
      },
      { upsert: true },
    );
  } catch (e) {
    if (e.code !== 11000) throw e; // 11000 = the unique index refused a second booking
    const booked = await bookedLocally(c.tenant, c.ndr_id);
    if (booked && differs(booked, a)) return { status: "conflict", existing: booked };
  }
  await store.event(c.tenant, c.awb, c.id, "tms.write_started", {
    action: a.type,
    ...(a.type === "address" ? {} : body),
    idempotency_key: key,
  });

  const deadline = c.source === "eval" ? Math.max(config.evalDeadlineMs, config.tmsDeadlineMs) : undefined;
  return attempt(await Write.findById(key).lean(), priority, deadline);
}

/** Sends one recorded write to the TMS and records the answer. */
async function attempt(w, priority, deadlineMs) {
  const tms = clientByTenant(w.tenant);
  const event = (type, detail) =>
    store.event(w.tenant, w.awb, w.conv_id, type, { action: w.action, ...detail });
  const update = (fields) => Write.updateOne({ _id: w._id }, { $set: fields, $inc: { tries: 1 } });
  try {
    if (!tms) throw new TmsError(0, "NO_KEY", "TMS key is not loaded", false);
    await tms.write(w.awb, ROUTE[w.action], w.payload, w._id, priority, deadlineMs);
  } catch (err) {
    const e = err instanceof TmsError ? err : new TmsError(0, "INTERNAL", String(err), false);
    if (e.definite) {
      await update({ status: "rejected", active: false, error: `${e.status} ${e.code}: ${e.message}` });
      await event("tms.write_rejected", { status: e.status, code: e.code });
      return { status: "rejected", code: e.code, http: e.status };
    }
    const wait = Math.min(900_000, 15_000 * 2 ** w.tries);
    await update({ error: `${e.code}: ${e.message}`, next_at: Date.now() + wait });
    await event("tms.write_unknown", { code: e.code, note: "Will retry with the same key" });
    return { status: "queued" };
  }

  await update({ status: "ok", done_at: Date.now(), error: null });
  if (w.action === "address") {
    const { line1, landmark, city, pincode } = w.payload;
    await store.updateShipment(w.tenant, w.awb, { address: { line1, landmark, city, pincode } });
  }
  if (w.action === "prepaid") await store.updateShipment(w.tenant, w.awb, { payment_mode: "PREPAID" });
  if (["reattempt", "address", "prepaid"].includes(w.action))
    await Conversation.updateMany({ tenant: w.tenant, ndr_id: w.ndr_id }, { $set: { rescued: true } });
  await event("tms.write_ok");
  return { status: "ok" };
}

export const dueWrites = () =>
  Write.find({ status: "pending", next_at: { $lte: Date.now() } })
    .sort({ at: 1 })
    .limit(10)
    .lean();
export const retryWrite = (w) => attempt(w, "background");
export const pendingFor = (convId) => Write.countDocuments({ conv_id: convId, status: "pending" });
export const giveUp = (w) => Write.updateOne({ _id: w._id }, { $set: { status: "failed", active: false } });
