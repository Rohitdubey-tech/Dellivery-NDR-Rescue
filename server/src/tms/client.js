import { createHash } from "node:crypto";
import { config } from "../config.js";
import { log } from "../agent/pii.js";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Sliding-window limiter, one per API key. Background work can never use the slots kept for live chats. */
export class RateLimiter {
  sent = [];
  pausedUntil = 0;
  queue = [];
  timer = null;
  rpm;
  reserved;
  windowMs;
  constructor(rpm, reserved, windowMs = 60_000) {
    this.rpm = rpm;
    this.reserved = Math.min(reserved, rpm - 1);
    this.windowMs = windowMs;
  }
  take(p) {
    return new Promise((go) => {
      this.queue.push({ p, go });
      this.pump();
    });
  }
  pause(ms) {
    this.pausedUntil = Math.max(this.pausedUntil, Date.now() + ms);
  }
  pump() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const now = Date.now();
    this.sent = this.sent.filter((t) => now - t < this.windowMs);
    while (this.queue.length && now >= this.pausedUntil) {
      let i = this.queue.findIndex((q) => q.p === "customer");
      const cap = i >= 0 ? this.rpm : this.rpm - this.reserved;
      if (i < 0) i = 0;
      if (this.sent.length >= cap) break;
      this.sent.push(now);
      this.queue.splice(i, 1)[0].go();
    }
    if (this.queue.length) {
      const wait = Math.max(
        this.pausedUntil - now,
        this.sent.length ? this.sent[0] + this.windowMs - now : 0,
        25,
      );
      this.timer = setTimeout(() => this.pump(), Math.min(wait, 1000));
    }
  }
}

export class TmsError extends Error {
  status;
  code;
  /** true: the TMS said no. false: we do not know whether a write landed. */
  definite;
  constructor(status, code, message, definite) {
    super(message);
    this.status = status;
    this.code = code;
    this.definite = definite;
  }
}

export class TmsClient {
  tenant;
  key;
  limiter;
  base;
  snaps = new Map();
  pins = new Map();
  constructor(key, base = config.tmsBaseUrl, limiter = new RateLimiter(config.tmsRpm, config.tmsReserved)) {
    this.key = key;
    this.base = base;
    this.limiter = limiter;
    this.tenant = createHash("sha256").update(key).digest("hex").slice(0, 12);
  }

  async request(method, path, o = {}) {
    if (method === "POST" && path.startsWith("/v1/shipments/") && !o.idemKey)
      throw new Error("shipment writes need an idempotency key");
    const until = Date.now() + (o.deadlineMs ?? config.tmsDeadlineMs);
    let last = new TmsError(0, "DEADLINE", "TMS did not answer in time", false),
      everSent = false;
    for (let attempt = 0; ; attempt++) {
      await this.limiter.take(o.priority ?? "customer");
      if (Date.now() >= until)
        throw everSent ? last : new TmsError(0, "DEADLINE", "No request slot in time", false);
      everSent = true;
      let wait = Math.min(8000, config.tmsBackoffMs * 2 ** attempt) * (0.5 + Math.random() / 2);
      try {
        const res = await fetch(this.base + path, {
          method,
          signal: AbortSignal.timeout(Math.max(500, Math.min(config.tmsTimeoutMs, until - Date.now()))),
          headers: {
            authorization: `Bearer ${this.key}`,
            accept: "application/json",
            ...(o.body !== undefined ? { "content-type": "application/json" } : {}),
            ...(o.idemKey ? { "idempotency-key": o.idemKey } : {}),
          },
          ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
        });
        const text = await res.text();
        let json = null;
        try {
          json = text ? JSON.parse(text) : {};
        } catch {
          /* handled below */
        }
        // A 2xx with an unreadable body may be a write that landed, so it is retried with the same key.
        if (res.ok && json !== null) return json;
        const code = String(json?.error?.code ?? json?.code ?? `HTTP_${res.status}`),
          msg = String(json?.error?.message ?? json?.message ?? `TMS answered ${res.status}`);
        if (res.status === 429) {
          const ra = res.headers.get("retry-after");
          const s = Number(ra);
          wait = Math.max(
            200,
            ra && Number.isFinite(s) ? s * 1000 : ra ? Date.parse(ra) - Date.now() || 2000 : 2000,
          );
          this.limiter.pause(wait);
          last = new TmsError(429, code, msg, false);
        } else if (res.ok || res.status >= 500 || res.status === 408 || res.status === 425)
          last = new TmsError(res.status, code, msg, false);
        else throw new TmsError(res.status, code, msg, true);
      } catch (e) {
        if (e instanceof TmsError) throw e;
        last = new TmsError(
          0,
          "NETWORK",
          e.name === "TimeoutError" ? "TMS timed out" : "TMS connection failed",
          false,
        );
      }
      log("tms.retry", {
        method,
        route: path.split("/").slice(0, 3).join("/"),
        attempt: attempt + 1,
        status: last.status,
        code: last.code,
        waitMs: Math.round(wait),
      });
      if (Date.now() + wait >= until) throw last;
      await sleep(wait);
    }
  }

  async *openNdrs(priority = "background") {
    let page = 1;
    while (page) {
      const r = await this.request("GET", `/v1/ndr?status=open&page=${page}&per_page=50`, {
        priority,
        deadlineMs: 180_000,
      });
      yield listOf(r);
      const next = r.next_page ?? r.pagination?.next_page ?? null;
      page = next && Number(next) > page ? Number(next) : null;
    }
  }
  async ndrByAwb(awb) {
    const list = listOf(await this.request("GET", `/v1/ndr?awb=${encodeURIComponent(awb)}`)).filter(
      (n) => n.awb === awb,
    );
    return (
      list.sort((a, b) => String(b.attempted_at ?? "").localeCompare(String(a.attempted_at ?? "")))[0] ?? null
    );
  }
  /** maxAgeMs lets a caller reuse a very recent read, because every call counts against 30 a minute. */
  async shipment(awb, priority = "customer", maxAgeMs = 0) {
    const hit = this.snaps.get(awb);
    if (hit && Date.now() - hit.at < maxAgeMs) return hit.v;
    const r = await this.request("GET", `/v1/shipments/${encodeURIComponent(awb)}`, {
      priority,
      deadlineMs:
        priority === "background" ? config.backgroundDeadlineMs : Math.min(12_000, config.tmsDeadlineMs),
    });
    const v = r.shipment ?? r.data ?? r;
    if (this.snaps.size > 500) this.snaps.clear();
    this.snaps.set(awb, { at: Date.now(), v });
    return v;
  }
  async pincode(pin, deadlineMs = config.tmsDeadlineMs) {
    const hit = this.pins.get(pin);
    if (hit && Date.now() - hit.at < 3_600_000) return hit.v;
    let v;
    try {
      const r0 = await this.request("GET", `/v1/pincodes/${pin}`, { deadlineMs });
      const r = r0.data ?? r0;
      v = { serviceable: Boolean(r.serviceable ?? r.is_serviceable ?? false), city: r.city ?? undefined };
    } catch (e) {
      if (e instanceof TmsError && e.definite && [400, 404, 422].includes(e.status))
        v = { serviceable: false };
      else throw e;
    }
    this.pins.set(pin, { at: Date.now(), v });
    return v;
  }
  write(awb, route, body, idemKey, priority = "customer", deadlineMs = config.tmsDeadlineMs) {
    this.snaps.delete(awb);
    return this.request("POST", `/v1/shipments/${encodeURIComponent(awb)}/${route}`, {
      body,
      idemKey,
      priority,
      deadlineMs,
    });
  }
}
const listOf = (r) => (Array.isArray(r) ? r : (r.data ?? r.items ?? r.ndrs ?? r.results ?? r.events ?? []));

const clients = new Map();
/** Keys live in memory only. The database stores a hash, so a leaked file holds no credentials. */
export function clientFor(key) {
  let c = [...clients.values()].find(
    (x) => x.tenant === createHash("sha256").update(key).digest("hex").slice(0, 12),
  );
  if (!c) {
    c = new TmsClient(key);
    clients.set(c.tenant, c);
  }
  return c;
}
export const clientByTenant = (t) => clients.get(t);
export const resetClients = () => clients.clear();
