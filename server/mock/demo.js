/** Runs the whole app with a mock TMS and a throwaway database: npm run demo */
import { packEvents, startMock } from "./tms.js";

const events = packEvents();
const mock = await startMock({ fail500: 0.08, loseWrites: 0.1, rpm: 600, events });
if (!events.length) {
  const reasons = ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "COD_NOT_READY", "CUSTOMER_REFUSED"];
  for (let i = 0; i < 12; i++) mock.addNdr({ reason_code: reasons[i % 4] });
}
// Set before the app loads, because it reads its settings on import.
Object.assign(process.env, {
  TMS_BASE_URL: mock.url,
  TMS_API_KEY: "test-key",
  ENABLE_EVAL_HOOKS: "1",
  OPS_PASSWORD: "",
  TMS_RPM: "500", // the real TMS allows 30, which would make a demo slow to fill
});
const { startMemoryDb } = await import("./memory-db.js");
const { createApp } = await import("../src/app.js");
const { config } = await import("../src/config.js");
const { startScheduler } = await import("../src/scheduler.js");

await startMemoryDb();
createApp().listen(config.port, () => {
  console.log(`Console: http://localhost:${config.port}/inbox`);
  startScheduler();
});
