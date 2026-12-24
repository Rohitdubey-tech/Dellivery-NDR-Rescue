import { Router } from "express";
import { receive, startConversation } from "../agent/orchestrator.js";
import { config } from "../config.js";
import { HttpError, text } from "../http.js";
import { store } from "../store.js";
import { clientFor } from "../tms/client.js";

/** Test hooks for the judges' automated tests. Off unless ENABLE_EVAL_HOOKS is true. */
export const evalRoutes = Router();

evalRoutes.use((req, res, next) => next(config.evalHooks ? undefined : new HttpError(404, "Not found")));

evalRoutes.post("/conversations", async (req, res) => {
  const key = text(req.body.tms_api_key, "tms_api_key", 300);
  const awb = text(req.body.awb, "awb", 60);
  const { conv, messages } = await startConversation(clientFor(key), awb, "eval");
  res.json({ conversation_id: conv.id, messages });
});

evalRoutes.post("/conversations/:id/messages", async (req, res) => {
  const conv = await store.conv(req.params.id);
  if (conv?.source !== "eval") throw new HttpError(404, "Conversation not found");
  res.json({ messages: await receive(conv.id, text(req.body.text, "text")) });
});
