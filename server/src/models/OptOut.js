import mongoose from "mongoose";

/** People who said STOP. `who` is a phone number, or one AWB for sandbox tests. */
const optOutSchema = new mongoose.Schema({ tenant: String, who: String, at: Number }, { versionKey: false });
optOutSchema.index({ tenant: 1, who: 1 }, { unique: true });

export const OptOut = mongoose.model("OptOut", optOutSchema);
