import mongoose from "mongoose";

/** The write ledger. Every change to the TMS is recorded here before it is sent. */
const writeSchema = new mongoose.Schema(
  {
    _id: String, // the idempotency key
    tenant: String,
    awb: String,
    ndr_id: String,
    conv_id: String,
    action: { type: String, enum: ["reattempt", "address", "prepaid", "rto", "opt_out"] },
    payload: mongoose.Schema.Types.Mixed,
    status: { type: String, enum: ["pending", "ok", "rejected", "failed"] },
    active: { type: Boolean, default: true }, // pending or saved, so it still counts
    error: String,
    tries: { type: Number, default: 0 },
    next_at: Number,
    at: Number,
    done_at: Number,
  },
  { versionKey: false, minimize: false },
);
writeSchema.index({ tenant: 1, ndr_id: 1 });
writeSchema.index({ status: 1, next_at: 1 });
// The database itself refuses a second live re-attempt for the same failure.
writeSchema.index(
  { tenant: 1, ndr_id: 1, action: 1 },
  {
    unique: true,
    name: "one_reattempt",
    partialFilterExpression: { action: "reattempt", active: true },
  },
);

export const Write = mongoose.model("Write", writeSchema);
