import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The project folder, where .env and data/ live. */
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
if (existsSync(ROOT + ".env") && process.env.NODE_ENV !== "test") process.loadEnvFile(ROOT + ".env");

const num = (k, d) => {
  const v = Number(process.env[k]);
  return process.env[k] && Number.isFinite(v) ? v : d;
};
const flag = (k, d = false) => (process.env[k] === undefined ? d : /^(1|true|yes|on)$/i.test(process.env[k]));

export const config = {
  port: num("PORT", 3000),
  mongoUri: process.env.MONGODB_URI ?? "", // for example mongodb://localhost:27017/ndr
  tmsBaseUrl: (process.env.TMS_BASE_URL ?? "https://d2fx6o52qv8n2b.cloudfront.net").replace(/\/$/, ""),
  tmsApiKey: process.env.TMS_API_KEY ?? "",
  evalHooks: flag("ENABLE_EVAL_HOOKS"),
  opsPassword: process.env.OPS_PASSWORD ?? "",
  publicUrl: process.env.PUBLIC_URL ?? "",
  // TMS allows 30/min. We stay under it so a clock skew never costs us a 429.
  tmsRpm: num("TMS_RPM", 28),
  // Requests per minute kept free for customers who are chatting right now.
  tmsReserved: num("TMS_RESERVED_RPM", 10),
  tmsTimeoutMs: num("TMS_TIMEOUT_MS", 8000),
  tmsDeadlineMs: num("TMS_DEADLINE_MS", 35000),
  // Test hooks must finish the write before they answer, so they can wait out a whole rate-limit window.
  evalDeadlineMs: num("EVAL_DEADLINE_MS", 75000),
  // Background calls queue behind live chats and the sync, so they wait longer.
  backgroundDeadlineMs: num("TMS_BACKGROUND_DEADLINE_MS", 180000),
  tmsBackoffMs: num("TMS_BACKOFF_MS", 300),
  pollSeconds: num("POLL_SECONDS", 300),
  autoOutreach: flag("AUTO_OUTREACH", true),
  outreachCap: num("OUTREACH_CAP", 60),
  reminderMinutes: num("REMINDER_MINUTES", 60),
  handoffMinutes: num("HANDOFF_MINUTES", 60),
  autoCall: flag("AUTO_CALL", true),
  model: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-6",
  llmEnabled: Boolean(process.env.ANTHROPIC_API_KEY) && !flag("LLM_DISABLED"),
  llmTimeoutMs: num("LLM_TIMEOUT_MS", 12000),
  // Cost assumptions, all shown in the console. Check them against real invoices.
  usdInPerMtok: num("LLM_USD_IN_PER_MTOK", 4),
  usdOutPerMtok: num("LLM_USD_OUT_PER_MTOK", 20),
  inrPerUsd: num("INR_PER_USD", 90),
  channelInrPerConversation: num("CHANNEL_INR_PER_CONVERSATION", 0.2),
};

const brands = JSON.parse(readFileSync(new URL("../config/brands.json", import.meta.url), "utf8"));
export const brandConfig = (brand) => ({ ...brands.default, ...(brands[brand] ?? {}) });
export const allBrands = brands;
/** Changes from the console. They apply to the next message, with no restart. */
export function setBrand(brand, c) {
  brands[brand] = c;
}
