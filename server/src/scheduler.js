import { nudge, startConversation, writeSettled } from "./agent/orchestrator.js";
import { log } from "./agent/pii.js";
import { config } from "./config.js";
import { Conversation } from "./models/Conversation.js";
import { Shipment } from "./models/Shipment.js";
import { store } from "./store.js";
import { clientFor } from "./tms/client.js";
import { dueWrites, giveUp, retryWrite } from "./writeback.js";

export const sync = { running: false, lastOk: 0, lastError: "", seen: 0 };

/** Reads every page of open NDRs. The webhook is only a hint, because it is known to drop events. */
export async function poll() {
  if (!config.tmsApiKey || sync.running) return;
  sync.running = true;
  const began = Date.now();
  const tms = clientFor(config.tmsApiKey);
  let seen = 0;
  let fresh = 0;
  try {
    for await (const page of tms.openNdrs()) {
      seen += page.length;
      fresh += await store.upsertShipments(tms.tenant, page);
    }
    await store.closeUnseen(tms.tenant, began);
    Object.assign(sync, { lastOk: Date.now(), lastError: "", seen });
    log("poll.done", { seen, fresh });
  } catch (e) {
    sync.lastError = e.message;
    log("poll.failed", { error: e.message });
  } finally {
    sync.running = false;
  }
}

/** Starts chats for the newest failures first, up to the pilot cap. */
export async function outreach() {
  if (!config.autoOutreach || !config.tmsApiKey) return;
  const tms = clientFor(config.tmsApiKey);
  const used = await Conversation.countDocuments({ tenant: tms.tenant, source: "pilot" });
  const room = Math.min(20, config.outreachCap - used);
  if (room <= 0) return;
  const next = await Shipment.find({ tenant: tms.tenant, open: true, contacted: false })
    .sort({ attempted_at: -1 })
    .limit(room)
    .lean();
  for (const s of next) await startConversation(tms, s.awb, "pilot", s.data);
}

/** Retries TMS writes that never got a clear answer. */
export async function drainWrites() {
  for (const w of await dueWrites()) {
    const result = await retryWrite(w);
    if (result.status === "ok") await writeSettled(w.conv_id, w.action, w.payload, true);
    // Opt-outs are retried for as long as it takes. Anything else goes to the desk after 8 tries.
    else if (result.status === "rejected" || (w.tries >= 8 && w.action !== "opt_out")) {
      await giveUp(w);
      await writeSettled(w.conv_id, w.action, w.payload, false);
    }
  }
}

/** Sends due reminders and hands silent chats to the desk. */
export async function remind() {
  const quietSince = Date.now() - Math.min(config.reminderMinutes, config.handoffMinutes) * 60_000;
  const quiet = await Conversation.find(
    { status: "waiting", mode: "agent", last_out_at: { $lt: quietSince } },
    "_id",
  ).lean();
  for (const c of quiet) await nudge(c._id);
}

/** Runs each job on a timer. A job never overlaps itself. */
export function startScheduler() {
  const every = (ms, name, job) => {
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        await job();
      } catch (e) {
        log(`${name}.failed`, { error: String(e?.message ?? e) });
      }
      busy = false;
    };
    run();
    setInterval(run, ms);
  };
  every(config.pollSeconds * 1000, "poll", poll);
  every(5_000, "outreach", outreach);
  every(10_000, "writes", drainWrites);
  every(30_000, "remind", remind);
}
