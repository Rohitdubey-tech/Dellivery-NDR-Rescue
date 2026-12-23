import mongoose from "mongoose";

/** One chat with one customer about one failed delivery. */
const conversationSchema = new mongoose.Schema(
  {
    _id: String,
    token: { type: String, unique: true }, // secret part of the customer's chat link
    tenant: String,
    awb: String,
    ndr_id: String,
    source: { type: String, enum: ["pilot", "eval", "test"] },
    latest: { type: Boolean, default: true }, // the newest chat for this shipment

    // Copied from the shipment so the inbox can filter without a join.
    brand: String,
    reason: String,
    name: String,
    city: String,

    lang: String,
    lang_locked: { type: Boolean, default: false },
    status: { type: String, enum: ["waiting", "resolved", "needs_ops", "closed", "opted_out"] },
    mode: { type: String, enum: ["agent", "human"], default: "agent" },
    needs_desk: { type: Boolean, default: false },
    outcome: String,
    rescued: { type: Boolean, default: false },
    handoff_reason: String,
    ctx: mongoose.Schema.Types.Mixed, // what the agent is asking and waiting for
    ringing: { type: Boolean, default: false },

    created_at: Number,
    first_reply_at: Number,
    last_in_at: Number,
    last_out_at: Number,
    last_at: Number,
    last_text: String,
    reminded_at: Number,
    resolved_at: Number,
    llm_calls: { type: Number, default: 0 },
    llm_usd: { type: Number, default: 0 },
  },
  { versionKey: false, minimize: false },
);
conversationSchema.index({ tenant: 1, awb: 1, created_at: -1 });
conversationSchema.index({ tenant: 1, latest: 1, needs_desk: -1, last_at: -1 });
conversationSchema.index({ status: 1, mode: 1, last_out_at: 1 });

export const Conversation = mongoose.model("Conversation", conversationSchema);
