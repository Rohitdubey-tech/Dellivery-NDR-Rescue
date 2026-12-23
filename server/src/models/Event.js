import mongoose from "mongoose";

/** One line in a shipment's timeline. */
const eventSchema = new mongoose.Schema(
  {
    _id: Number,
    tenant: String,
    awb: String,
    conv_id: String,
    type: String,
    detail: mongoose.Schema.Types.Mixed,
    at: Number,
  },
  { versionKey: false, minimize: false },
);
eventSchema.index({ tenant: 1, awb: 1, _id: 1 });

export const Event = mongoose.model("Event", eventSchema);
