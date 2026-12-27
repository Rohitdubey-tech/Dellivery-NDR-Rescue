import { timingSafeEqual } from "node:crypto";
import { log } from "./agent/pii.js";
import { config } from "./config.js";
import { bus } from "./store.js";
import { clientFor, TmsError } from "./tms/client.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Reads a required text field from a request body. */
export function text(value, name, max = 2000) {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `"${name}" is required`);
  return value.trim().slice(0, max);
}

/** The TMS client for this deployment's own key. */
export function pilotTms() {
  if (!config.tmsApiKey) throw new HttpError(503, "TMS_API_KEY is not set");
  return clientFor(config.tmsApiKey);
}
export const pilotTenant = () => (config.tmsApiKey ? pilotTms().tenant : "");

/** Middleware: asks for the desk password, if one is set. */
export function requireOps(req, res, next) {
  if (!config.opsPassword) return next();
  const credentials = Buffer.from(
    (req.headers.authorization ?? "").replace(/^Basic /, ""),
    "base64",
  ).toString();
  const given = Buffer.from(credentials.split(":").slice(1).join(":"));
  const wanted = Buffer.from(config.opsPassword);
  if (given.length === wanted.length && timingSafeEqual(given, wanted)) return next();
  res.set("WWW-Authenticate", 'Basic realm="NDR desk", charset="UTF-8"');
  res.status(401).send("Sign in to open the console");
}

const streams = new Set();
/** Ends every live-update connection. Browsers reconnect by themselves. */
export const endLiveUpdates = () => streams.forEach((res) => res.end());

/** Keeps a connection open and tells the browser when a conversation changes (server-sent events). */
export function liveUpdates(req, res, wants) {
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  res.write(": ok\n\n");
  const onChange = (id) => wants(id) && res.write(`data: ${JSON.stringify({ id })}\n\n`);
  const heartbeat = setInterval(() => res.write(": beat\n\n"), 20_000);
  bus.on("change", onChange);
  streams.add(res);
  req.on("close", () => {
    bus.off("change", onChange);
    streams.delete(res);
    clearInterval(heartbeat);
  });
}

/** Express error handler. Turns any error into a short JSON message. */
export function errorHandler(err, req, res, next) {
  let status = err.status ?? 500;
  if (err instanceof TmsError) status = err.definite ? err.status : 503;
  if (status >= 500) log("http.error", { route: req.baseUrl, error: err.message });
  if (res.headersSent) return next(err);
  const message = err.type?.startsWith("entity.") ? "Body must be a JSON object" : err.message;
  res.status(status).json({ error: status === 500 ? "Something went wrong" : message });
}
