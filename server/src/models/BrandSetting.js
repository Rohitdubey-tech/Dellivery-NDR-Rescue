import mongoose from "mongoose";

/** Brand settings changed in the console. They win over config/brands.json. */
const brandSettingSchema = new mongoose.Schema(
  { _id: String, tone: String, allowed_actions: [String], languages: [String] },
  { versionKey: false },
);

export const BrandSetting = mongoose.model("BrandSetting", brandSettingSchema);
