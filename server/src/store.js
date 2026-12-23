import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { setBrand } from "./config.js";
import { BrandSetting } from "./models/BrandSetting.js";
import { Conversation } from "./models/Conversation.js";
import { Event } from "./models/Event.js";
import { Message } from "./models/Message.js";
import { OptOut } from "./models/OptOut.js";
import { Shipment } from "./models/Shipment.js";

/** Tells open browser tabs that a conversation changed. */
export const bus = new EventEmitter();
bus.setMaxListeners(500);

export const freshCtx = () => ({ ask: "open", pending: [], partial: {}, asked: {}, unclear: 0 });

let lastId = 0;
/** Ids that always go up, so messages and events sort in the order they happened. */
const nextId = () => (lastId = Math.max(lastId + 1, Date.now() * 1000));

const toConv = (doc) => {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { ...rest, id: _id, ctx: { ...freshCtx(), ...rest.ctx } };
};

const newEvent = (tenant, awb, conv_id, type, detail) => ({
  _id: nextId(),
  tenant,
  awb,
  conv_id,
  type,
  detail: JSON.parse(JSON.stringify(detail)), // drops undefined fields
  at: Date.now(),
});

/** Every read and write to MongoDB that the agent needs. */
export const store = {
  // ---------- shipments ----------
  /** Saves a page of NDRs from the TMS and returns how many are new. */
  async upsertShipments(tenant, ndrs) {
    if (!ndrs.length) return 0;
    const awbs = ndrs.map((n) => n.awb);
    const known = await Shipment.find({ tenant, awb: { $in: awbs } }, "awb ndr_id").lean();
    const oldNdr = new Map(known.map((s) => [s.awb, s.ndr_id]));
    const fresh = ndrs.filter((n) => oldNdr.get(n.awb) !== n.ndr_id);
    const freshAwbs = new Set(fresh.map((n) => n.awb));

    await Shipment.bulkWrite(
      ndrs.map((n) => ({
        updateOne: {
          filter: { tenant, awb: n.awb },
          update: {
            $set: {
              ndr_id: n.ndr_id,
              brand: n.brand,
              reason: n.reason_code,
              attempted_at: n.attempted_at ?? "",
              data: n,
              open: true,
              seen_at: Date.now(),
              ...(freshAwbs.has(n.awb) ? { contacted: false } : {}),
            },
          },
          upsert: true,
        },
      })),
    );
    await Event.insertMany(
      fresh.map((n) =>
        newEvent(tenant, n.awb, null, "ndr.received", {
          reason: n.reason_code,
          remark: n.courier_remark,
          attempt: n.attempt_no,
        }),
      ),
    );
    return fresh.length;
  },

  async shipment(tenant, awb) {
    return (await Shipment.findOne({ tenant, awb }).lean())?.data ?? null;
  },

  updateShipment: (tenant, awb, fields) => {
    const set = Object.fromEntries(Object.entries(fields).map(([k, v]) => [`data.${k}`, v]));
    return Shipment.updateOne({ tenant, awb }, { $set: set });
  },

  /** NDRs missing from the latest full sync are no longer open. */
  closeUnseen: (tenant, before) =>
    Shipment.updateMany({ tenant, open: true, seen_at: { $lt: before } }, { $set: { open: false } }),

  // ---------- conversations ----------
  async createConv(tenant, ndr, source, lang, rescued = false) {
    await Conversation.updateMany({ tenant, awb: ndr.awb, latest: true }, { $set: { latest: false } });
    const now = Date.now();
    const conv = await Conversation.create({
      _id: `conv_${randomBytes(9).toString("base64url")}`,
      token: randomBytes(18).toString("base64url"),
      tenant,
      awb: ndr.awb,
      ndr_id: ndr.ndr_id,
      source,
      brand: ndr.brand,
      reason: ndr.reason_code,
      name: ndr.customer.name,
      city: ndr.address.city,
      lang,
      rescued: Boolean(rescued),
      status: "waiting",
      ctx: freshCtx(),
      created_at: now,
      last_at: now,
    });
    await Shipment.updateOne({ tenant, awb: ndr.awb }, { $set: { contacted: true } });
    return toConv(conv.toObject());
  },

  conv: async (id) => toConv(await Conversation.findById(id).lean()),
  convByToken: async (token) => toConv(await Conversation.findOne({ token }).lean()),
  latestConv: async (tenant, awb) =>
    toConv(await Conversation.findOne({ tenant, awb }).sort({ created_at: -1, latest: -1 }).lean()),

  async save(c) {
    const fields = {};
    for (const key of [
      "lang",
      "lang_locked",
      "status",
      "mode",
      "outcome",
      "handoff_reason",
      "ringing",
      "first_reply_at",
      "last_in_at",
      "last_out_at",
      "last_text",
      "reminded_at",
      "resolved_at",
      "llm_calls",
      "llm_usd",
    ])
      fields[key] = c[key] ?? null;
    fields.ctx = JSON.parse(JSON.stringify(c.ctx));
    fields.needs_desk = c.status === "needs_ops" || c.mode === "human";
    fields.last_at = Math.max(c.last_in_at ?? 0, c.last_out_at ?? 0, c.created_at);
    await Conversation.updateOne({ _id: c.id }, { $set: fields });
    bus.emit("change", c.id);
  },

  // ---------- messages and timeline ----------
  async message(c, author, text, channel = "chat") {
    const at = Date.now();
    await Message.create({ _id: nextId(), conv_id: c.id, author, channel, text, at });
    c.last_text = text;
    if (author === "customer") {
      c.last_in_at = at;
      c.first_reply_at ??= at;
    } else c.last_out_at = at;
    await store.event(c.tenant, c.awb, c.id, `message.${author}`, { channel });
    bus.emit("change", c.id);
  },

  messages: async (convId) =>
    (await Message.find({ conv_id: convId }).sort({ _id: 1 }).lean()).map(({ _id, ...m }) => ({
      id: _id,
      ...m,
    })),

  event: (tenant, awb, convId, type, detail = {}) =>
    Event.create(newEvent(tenant, awb, convId, type, detail)),

  events: async (tenant, awb) =>
    (await Event.find({ tenant, awb }).sort({ _id: 1 }).lean()).map(({ _id, ...e }) => ({ id: _id, ...e })),

  // ---------- opt-outs and brands ----------
  /**
   * Real customers are blocked by phone, across all their shipments.
   * Sandbox test shipments all share one fake phone, so those are blocked one by one.
   */
  optKey: (source, ndr) => (source === "pilot" ? ndr.customer.phone : `awb:${ndr.awb}`),
  optedOut: async (tenant, who) => Boolean(await OptOut.exists({ tenant, who })),
  optOut: (tenant, who) =>
    OptOut.updateOne({ tenant, who }, { $setOnInsert: { at: Date.now() } }, { upsert: true }),

  async saveBrand(brand, settings) {
    await BrandSetting.updateOne({ _id: brand }, { $set: settings }, { upsert: true });
    setBrand(brand, settings);
  },
};

const locks = new Map();
/** Runs work on one shipment strictly in order, so two fast messages cannot book twice. */
export function withLock(key, fn) {
  const run = (locks.get(key) ?? Promise.resolve()).then(fn, fn);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return run;
}
export const lockKey = (c) => `${c.tenant}:${c.awb}`;
