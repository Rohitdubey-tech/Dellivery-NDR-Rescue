import { Router } from "express";
import { log } from "../agent/pii.js";
import { config } from "../config.js";
import { pilotTms } from "../http.js";
import { store } from "../store.js";

export const webhookRoutes = Router();

/** The TMS does not sign its webhook, so we take only the AWB from it and read the facts from the TMS. */
webhookRoutes.post("/tms", async (req, res) => {
  const awb = req.body.awb ?? req.body.data?.awb ?? req.body.ndr?.awb;
  res.status(202).json({ ok: true });
  if (typeof awb !== "string" || awb.length > 60 || !config.tmsApiKey) return;
  try {
    const tms = pilotTms();
    if (await store.shipment(tms.tenant, awb)) return;
    const ndr = await tms.ndrByAwb(awb);
    if (ndr) await store.upsertShipments(tms.tenant, [ndr]);
  } catch (e) {
    log("webhook.failed", { error: e.message });
  }
});
