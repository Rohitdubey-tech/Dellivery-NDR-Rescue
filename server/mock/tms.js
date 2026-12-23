/** Local stand-in for the TMS, built from its public docs. It is deliberately worse behaved than the real one. */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { checkDate } from "../src/agent/dates.js";

const PACK = fileURLToPath(new URL("../../data/pack/ndr_events.jsonl", import.meta.url));

let seq = 0; // Shared, so two mocks in one process never reuse an AWB.
export async function startMock(opts = {}, port = 0) {
  const shipments = new Map(),
    idem = new Map(),
    hits = new Map(),
    tenants = new Set(["test-key"]);
  const stats = { calls: 0, s429: 0, s500: 0, lost: 0 };
  const rnd = opts.random ?? Math.random,
    now = opts.now ?? (() => new Date());
  const add = (e) =>
    shipments.set(e.awb, {
      ndr: { status: "open", ...e },
      writes: [],
      next: null,
      timeline: [{ at: e.attempted_at, event: "DELIVERY_FAILED", detail: e.reason_code }],
      optedOut: false,
    });
  const addNdr = (o = {}) => {
    seq++;
    const e = {
      ndr_id: `NDRT${seq}`,
      awb: `DLVT${100000 + seq}`,
      brand: "Plum",
      reason_code: "CUSTOMER_NOT_REACHABLE",
      courier_remark: "Phone switched off, no answer at door",
      attempt_no: 1,
      attempted_at: now().toISOString(),
      payment_mode: "COD",
      cod_amount: 599,
      ...o,
      customer: {
        name: "Asha Rao",
        phone: String(9000000000 + seq),
        preferred_language: null,
        ...o.customer,
      },
      address: { line1: "12, Gandhi Nagar", city: "Mumbai", pincode: "400013", ...o.address },
      items: o.items ?? [{ sku: "SKU1", name: "Face Wash", qty: 1 }],
    };
    add(e);
    return e;
  };
  for (const e of opts.events ?? []) add(e);

  const view = (s) => ({
    awb: s.ndr.awb,
    status: s.writes.some((w) => w.act === "rto") ? "RTO_CONFIRMED" : s.next ? "REATTEMPT_SCHEDULED" : "NDR",
    next_attempt: s.next,
    address: s.ndr.address,
    payment_mode: s.ndr.payment_mode,
    opted_out: s.optedOut,
  });
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const send = (s, b, h = {}) => {
      res.writeHead(s, { "content-type": "application/json", ...h });
      res.end(JSON.stringify(b));
    };
    const err = (s, code, message, h = {}) => send(s, { error: { code, message } }, h);
    const url = new URL(req.url, "http://x"),
      p = url.pathname.split("/").filter(Boolean);
    stats.calls++;
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return err(400, "BAD_JSON", "Invalid JSON");
    }
    if (req.method === "POST" && url.pathname === "/v1/sandbox/tenants") {
      const k = `mock_${randomBytes(6).toString("hex")}`;
      tenants.add(k);
      return send(201, { api_key: k });
    }
    const key = (req.headers.authorization ?? "").replace("Bearer ", "");
    if (!tenants.has(key)) return err(401, "UNAUTHORIZED", "Missing or invalid API key");
    const t = Date.now(),
      h = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
    if (h.length >= (opts.rpm ?? 30)) {
      stats.s429++;
      return err(429, "RATE_LIMITED", "Too many requests", {
        "retry-after": String(Math.ceil((h[0] + 60_000 - t) / 1000)),
      });
    }
    h.push(t);
    hits.set(key, h);
    if (rnd() < (opts.fail500 ?? 0)) {
      stats.s500++;
      return err(500, "INTERNAL", "Something went wrong");
    }

    if (req.method === "GET" && p[1] === "ndr") {
      let list = [...shipments.values()].map((s) => s.ndr);
      const awb = url.searchParams.get("awb"),
        st = url.searchParams.get("status");
      if (awb) list = list.filter((n) => n.awb === awb);
      if (st) list = list.filter((n) => n.status === st);
      const page = Number(url.searchParams.get("page") ?? 1),
        per = Math.min(50, Number(url.searchParams.get("per_page") ?? 50));
      return send(200, {
        data: list.slice((page - 1) * per, page * per),
        page,
        per_page: per,
        total: list.length,
        next_page: page * per < list.length ? page + 1 : null,
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/sandbox/ndr")
      return send(
        201,
        addNdr({
          reason_code: body.reason_code ?? "CUSTOMER_NOT_REACHABLE",
          customer: {
            ...(body.customer_name ? { name: body.customer_name } : {}),
            preferred_language: body.language ?? null,
          },
        }),
      );
    if (req.method === "GET" && p[1] === "pincodes")
      return /^[1-8]\d{5}$/.test(p[2]) && !p[2].endsWith("99")
        ? send(200, { pincode: p[2], valid: true, serviceable: true })
        : send(200, { pincode: p[2], valid: /^\d{6}$/.test(p[2]), serviceable: false });
    if (p[1] !== "shipments") return err(404, "NOT_FOUND", "No such route");
    const s = shipments.get(p[2]);
    if (!s) return err(404, "NOT_FOUND", "No such shipment");
    if (req.method === "GET") return send(200, { ...view(s), timeline: s.timeline });
    const ik = req.headers["idempotency-key"];
    if (ik && idem.has(key + ik)) return send(200, idem.get(key + ik));
    const act = p[3];
    if (act === "reattempt") {
      const bad =
        !["morning", "afternoon", "evening"].includes(body.slot) ||
        !body.date ||
        ["sunday", "too_far", "past"].includes(checkDate(body.date, undefined, now()) ?? "");
      if (bad) return err(422, "INVALID_DATE", "Date or slot not allowed");
    }
    if (act === "address" && (!/^[1-8]\d{5}$/.test(body.pincode) || body.pincode.endsWith("99")))
      return err(422, "PINCODE_NOT_SERVICEABLE", "Pincode not served");
    if (act === "address" && !body.line1) return err(422, "INVALID", "line1 is required");
    s.writes.push({ act, body, at: new Date().toISOString() });
    if (act === "reattempt") s.next = { date: body.date, slot: body.slot };
    s.timeline.push({
      at: now().toISOString(),
      ...{
        reattempt: { event: "REATTEMPT_SCHEDULED", detail: `${body.date} ${body.slot}: ${body.note ?? ""}` },
        address: { event: "ADDRESS_UPDATED", detail: `${body.line1}, ${body.pincode}` },
        "payment-mode": { event: "PAYMENT_LINK_SENT", detail: "" },
        rto: { event: "RTO_CONFIRMED", detail: body.reason },
        "opt-out": { event: "CUSTOMER_OPTED_OUT", detail: "" },
      }[act],
    });
    if (act === "opt-out") s.optedOut = true;
    if (act === "address") Object.assign(s.ndr.address, body);
    if (act === "payment-mode") s.ndr.payment_mode = "PREPAID_PENDING";
    if (["rto", "reattempt"].includes(act)) s.ndr.status = "closed";
    const out = structuredClone(view(s));
    if (ik) idem.set(key + ik, out);
    if (rnd() < (opts.loseWrites ?? 0)) {
      stats.lost++;
      return rnd() < 0.5 ? void req.socket.destroy() : err(500, "INTERNAL", "Something went wrong");
    }
    send(200, out);
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    server,
    shipments,
    opts,
    stats,
    addNdr,
    close: () =>
      new Promise((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  };
}
export const packEvents = () =>
  existsSync(PACK)
    ? readFileSync(PACK, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l))
    : [];
if (import.meta.main) {
  const m = await startMock(
    { fail500: 0.08, loseWrites: 0.1, events: packEvents() },
    Number(process.env.MOCK_PORT ?? 4010),
  );
  console.log(`Mock TMS on ${m.url}, key: test-key, ${m.shipments.size} NDRs`);
}
