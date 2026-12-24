import { Router } from "express";
import { answerCall, receive, suggestions } from "../agent/orchestrator.js";
import { HttpError, liveUpdates, text } from "../http.js";
import { Write } from "../models/Write.js";
import { store } from "../store.js";

/** The customer's side of a chat. The token in the link is the only key. */
export const chatRoutes = Router();

chatRoutes.param("token", async (req, res, next, token) => {
  req.conv = await store.convByToken(token);
  next(req.conv ? undefined : new HttpError(404, "This chat link is not valid"));
});

chatRoutes.get("/:token", async (req, res) => {
  const c = req.conv;
  const [ndr, writes, messages] = await Promise.all([
    store.shipment(c.tenant, c.awb),
    Write.find({ tenant: c.tenant, ndr_id: c.ndr_id, status: "ok", action: { $ne: "opt_out" } }).lean(),
    store.messages(c.id),
  ]);
  const booked = writes.find((w) => w.action === "reattempt")?.payload;
  res.json({
    brand: ndr.brand,
    item: ndr.items?.[0]?.name ?? "Parcel",
    amount: ndr.cod_amount,
    lang: c.lang,
    outcome: c.outcome,
    saved: writes.length > 0,
    booked: booked ? { date: booked.date, slot: booked.slot } : null,
    with_desk: c.mode === "human" || c.status === "needs_ops",
    opted_out: c.status === "opted_out",
    ringing: c.ringing,
    suggestions: suggestions(c),
    messages: messages.map(({ id, author, text, at }) => ({ id, author, text, at })),
  });
});

chatRoutes.get("/:token/live", (req, res) => liveUpdates(req, res, (id) => id === req.conv.id));

chatRoutes.post("/:token/messages", async (req, res) => {
  const channel = req.body.channel === "voice" ? "voice" : "chat";
  res.json({ messages: await receive(req.conv.id, text(req.body.text, "text"), channel) });
});

chatRoutes.post("/:token/call", async (req, res) => {
  await answerCall(req.conv.id, Boolean(req.body.accept));
  res.json({ ok: true });
});
