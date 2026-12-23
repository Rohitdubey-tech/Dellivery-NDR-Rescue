import { config } from "./config.js";
import { Conversation } from "./models/Conversation.js";
import { Event } from "./models/Event.js";
import { Shipment } from "./models/Shipment.js";
import { Write } from "./models/Write.js";

/** Counts documents where a condition holds, inside a $group stage. */
const countIf = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });
const REPLIED = { $gt: ["$first_reply_at", 0] };
const RESCUED = { $and: ["$rescued", { $ne: ["$outcome", "rto"] }] };
const pilot = (tenant) => ({ tenant, source: "pilot", latest: true });

const median = (sorted) => {
  if (!sorted.length) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Figures for the ops head. "Rescued" means a fix was saved in the TMS, not that the parcel was delivered. */
export async function metrics(tenant) {
  const [open, reasons, [totals = {}], resolved] = await Promise.all([
    Shipment.countDocuments({ tenant, open: true }),
    Shipment.aggregate([
      { $match: { tenant, open: true } },
      { $group: { _id: "$reason", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
    ]),
    Conversation.aggregate([
      { $match: pilot(tenant) },
      {
        $group: {
          _id: null,
          contacted: { $sum: 1 },
          replied: countIf(REPLIED),
          resolved: countIf({ $eq: ["$status", "resolved"] }),
          rescued: countIf(RESCUED),
          needs_ops: countIf("$needs_desk"),
          opted_out: countIf({ $eq: ["$status", "opted_out"] }),
          rto: countIf({ $eq: ["$outcome", "rto"] }),
          llm_calls: { $sum: "$llm_calls" },
          llm_usd: { $sum: "$llm_usd" },
        },
      },
    ]),
    Conversation.find(
      { ...pilot(tenant), status: "resolved", resolved_at: { $gt: 0 } },
      "resolved_at created_at",
    ).lean(),
  ]);
  const { contacted = 0, rescued = 0, llm_usd = 0 } = totals;
  const minutes = resolved.map((c) => (c.resolved_at - c.created_at) / 60_000).sort((a, b) => a - b);
  const cost = llm_usd * config.inrPerUsd + contacted * config.channelInrPerConversation;
  return {
    open,
    contacted,
    rescued,
    replied: totals.replied ?? 0,
    resolved: totals.resolved ?? 0,
    needs_ops: totals.needs_ops ?? 0,
    opted_out: totals.opted_out ?? 0,
    rto: totals.rto ?? 0,
    llm_calls: totals.llm_calls ?? 0,
    rescued_pct: contacted ? (rescued / contacted) * 100 : null,
    median_minutes: median(minutes),
    cost_inr: cost,
    cost_per_rescue_inr: rescued ? cost / rescued : null,
    reasons: reasons.map((r) => ({ k: r._id, n: r.n })),
  };
}

const ACTIVITY = [
  "conversation.resolved",
  "conversation.handoff",
  "conversation.closed",
  "customer.opted_out",
  "reminder.sent",
  "ops.takeover",
  "ops.booked",
  "message.customer",
];

/** Detail for the Insights view. */
export async function insights(tenant) {
  const splitBy = async (field) =>
    (
      await Conversation.aggregate([
        { $match: pilot(tenant) },
        {
          $group: {
            _id: `$${field}`,
            contacted: { $sum: 1 },
            replied: countIf(REPLIED),
            rescued: countIf(RESCUED),
          },
        },
        { $sort: { contacted: -1 } },
      ])
    ).map(({ _id, ...rest }) => ({ k: _id, ...rest }));

  const chats = await Conversation.find({ tenant, source: { $ne: "eval" } }, "name brand source").lean();
  const byId = new Map(chats.map((c) => [c._id, c]));
  const pilotIds = chats.filter((c) => c.source === "pilot").map((c) => c._id);

  const [totals, by_language, by_reason, actions, events] = await Promise.all([
    metrics(tenant),
    splitBy("lang"),
    splitBy("reason"),
    Write.aggregate([
      { $match: { tenant, status: "ok", conv_id: { $in: pilotIds } } },
      { $group: { _id: "$action", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
    ]),
    Event.find({ tenant, type: { $in: ACTIVITY }, conv_id: { $in: [...byId.keys()] } })
      .sort({ _id: -1 })
      .limit(14)
      .lean(),
  ]);
  return {
    metrics: totals,
    by_language,
    by_reason,
    actions: actions.map((a) => ({ k: a._id, n: a.n })),
    activity: events.map(({ _id, ...e }) => ({
      id: _id,
      ...e,
      name: byId.get(e.conv_id).name,
      brand: byId.get(e.conv_id).brand,
    })),
  };
}
