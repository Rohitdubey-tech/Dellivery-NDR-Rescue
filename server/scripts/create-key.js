/** Creates a TMS sandbox key and stores it in .env without printing it. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENV = ROOT + ".env";
const base = process.env.TMS_BASE_URL ?? "https://d2fx6o52qv8n2b.cloudfront.net",
  env = existsSync(ENV) ? readFileSync(ENV, "utf8") : readFileSync(ROOT + ".env.example", "utf8");
if (/^TMS_API_KEY=\S+/m.test(env)) {
  console.log("TMS_API_KEY is already set in .env");
  process.exit(0);
}
for (let i = 0; i < 5; i++) {
  const r = await fetch(`${base}/v1/sandbox/tenants`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "ndr-rescue-dev" }),
  });
  if (r.status >= 500 || r.status === 429) {
    await new Promise((f) => setTimeout(f, 1000 * 2 ** i));
    continue;
  }
  const j = await r.json();
  const key = j.api_key ?? j.key ?? j.token ?? j.data?.api_key ?? j.data?.key ?? j.tenant?.api_key;
  if (!r.ok || !key) {
    console.error(`No key returned (HTTP ${r.status}). Fields: ${Object.keys(j).join(", ")}`);
    process.exit(1);
  }
  writeFileSync(
    ENV,
    /^TMS_API_KEY=/m.test(env)
      ? env.replace(/^TMS_API_KEY=.*$/m, `TMS_API_KEY=${key}`)
      : `${env}\nTMS_API_KEY=${key}\n`,
    { mode: 0o600 },
  );
  console.log("Saved TMS_API_KEY to .env");
  process.exit(0);
}
console.error("The TMS kept failing. Try again in a minute.");
process.exit(1);
