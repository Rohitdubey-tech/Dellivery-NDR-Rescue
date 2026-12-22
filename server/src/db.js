import mongoose from "mongoose";
import { setBrand } from "./config.js";
import { BrandSetting } from "./models/BrandSetting.js";
import { Conversation } from "./models/Conversation.js";
import { Event } from "./models/Event.js";
import { Message } from "./models/Message.js";
import { OptOut } from "./models/OptOut.js";
import { Shipment } from "./models/Shipment.js";
import { Write } from "./models/Write.js";

/** Connects, builds the indexes, and loads saved brand settings. */
export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Bookings rely on the unique indexes, so wait until they exist.
  await Promise.all(
    [Shipment, Conversation, Message, Event, Write, OptOut, BrandSetting].map((m) => m.init()),
  );
  for (const { _id, ...settings } of await BrandSetting.find().lean()) setBrand(_id, settings);
}
export const closeDb = () => mongoose.disconnect();
