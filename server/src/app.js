import express from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { config, ROOT } from "./config.js";
import { errorHandler, HttpError, requireOps } from "./http.js";
import { chatRoutes } from "./routes/chat.js";
import { evalRoutes } from "./routes/eval.js";
import { opsRoutes } from "./routes/ops.js";
import { webhookRoutes } from "./routes/webhooks.js";

const CLIENT = join(ROOT, "client", "dist"); // the built React app

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));
  app.use((req, res, next) => {
    req.body ??= {};
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'",
    });
    if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/healthz", (req, res) =>
    res.json({
      ok: true,
      eval_hooks: config.evalHooks,
      tms_key: Boolean(config.tmsApiKey),
      llm: config.llmEnabled,
    }),
  );
  app.use("/api/eval", evalRoutes);
  app.use("/api/webhooks", webhookRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/ops", requireOps, opsRoutes);
  app.use("/api", () => {
    throw new HttpError(404, "Not found");
  });

  // React app. The welcome page and customer chats are public. Every other page is the console.
  app.use(express.static(CLIENT, { index: false }));
  const page = (req, res) => {
    if (!existsSync(join(CLIENT, "index.html"))) throw new HttpError(503, 'Run "npm run build" first');
    res.set("Cache-Control", "no-cache").sendFile(join(CLIENT, "index.html"));
  };
  app.get(["/", "/chat/:token"], page);
  app.get(["/inbox", "/insights", "/brands"], requireOps, page);
  app.use(() => {
    throw new HttpError(404, "Not found");
  });
  app.use(errorHandler);
  return app;
}
