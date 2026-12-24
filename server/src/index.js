import { log } from "./agent/pii.js";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { closeDb, connectDb } from "./db.js";
import { startScheduler } from "./scheduler.js";

if (!config.mongoUri) {
  console.error('MONGODB_URI is not set. Add it to .env, or use "npm run demo", which needs no database.');
  process.exit(1);
}
await connectDb(config.mongoUri);
const server = createApp().listen(config.port, () => {
  log("server.started", { port: config.port, eval_hooks: config.evalHooks, llm: config.llmEnabled });
  if (!config.opsPassword)
    log("warning", { note: "OPS_PASSWORD is not set, so anyone can open the console" });
  startScheduler();
});

process.on("SIGTERM", () => {
  server.close();
  server.closeAllConnections();
  closeDb().finally(() => process.exit(0));
});
