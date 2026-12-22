import mongoose from "mongoose";

/** One failed delivery, copied from the TMS. */
const shipmentSchema = new mongoose.Schema(
  {
    tenant: { type: String, required: true },
    awb: { type: String, required: true },
    ndr_id: { type: String, required: true },
    brand: String,
    reason: String,
    attempted_at: String,
    data: mongoose.Schema.Types.Mixed, // the full record as the TMS sent it
    open: { type: Boolean, default: true },
    contacted: { type: Boolean, default: false },
    seen_at: Number,
  },
  { versionKey: false },
);
shipmentSchema.index({ tenant: 1, awb: 1 }, { unique: true });
shipmentSchema.index({ tenant: 1, open: 1, contacted: 1, attempted_at: -1 });

export const Shipment = mongoose.model("Shipment", shipmentSchema);
