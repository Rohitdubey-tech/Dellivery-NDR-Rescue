import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    _id: Number, // always increasing, so sorting by id gives the chat order
    conv_id: { type: String, index: true },
    author: { type: String, enum: ["customer", "agent", "ops"] },
    channel: { type: String, enum: ["chat", "voice"], default: "chat" },
    text: String,
    at: Number,
  },
  { versionKey: false },
);

export const Message = mongoose.model("Message", messageSchema);
