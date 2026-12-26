process.env.NODE_ENV = "test";
process.env.LLM_DISABLED = "1";
process.env.TMS_BACKOFF_MS = "2";
process.env.TMS_RPM = process.env.TMS_RPM ?? "100000";
process.env.ENABLE_EVAL_HOOKS = "1";
process.env.AUTO_OUTREACH = "0";
process.env.EVAL_DEADLINE_MS = "100";
process.env.TMS_BACKGROUND_DEADLINE_MS = "2000";
export const { startMock } = await import("../mock/tms.js");
export const { TmsClient, RateLimiter, TmsError, clientFor, resetClients } =
  await import("../src/tms/client.js");
export const agent = await import("../src/agent/orchestrator.js");
export const { store } = await import("../src/store.js");
export const { Conversation } = await import("../src/models/Conversation.js");
export const { OptOut } = await import("../src/models/OptOut.js");
export const { Write } = await import("../src/models/Write.js");
export const { config } = await import("../src/config.js");
export const writeback = await import("../src/writeback.js");
const { startMemoryDb } = await import("../mock/memory-db.js");
await startMemoryDb();

/** Tuesday 22 Dec 2026, 11:00 IST. */
export const TUE = new Date("2026-12-22T05:30:00Z");
export async function world(opts = {}, now = TUE) {
  agent.clock.now = () => now;
  const mock = await startMock({ rpm: 1e9, now: () => now, ...opts });
  config.tmsBaseUrl = mock.url;
  resetClients();
  const tms = clientFor("test-key");
  const open = async (o = {}) => {
    const n = mock.addNdr(o);
    const r = await agent.startConversation(tms, n.awb, "eval");
    const ship = mock.shipments.get(n.awb);
    return {
      n,
      id: r.conv.id,
      first: r.messages.map((m) => m.text).join("\n"),
      ship,
      writes: () => ship.writes,
      conv: () => store.conv(r.conv.id),
      say: async (t) => (await agent.receive(r.conv.id, t)).map((m) => m.text).join("\n"),
    };
  };
  return { mock, tms, open };
}
