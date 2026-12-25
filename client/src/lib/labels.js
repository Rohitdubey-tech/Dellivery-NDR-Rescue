export const REASON = {
  CUSTOMER_NOT_REACHABLE: "Not reachable",
  ADDRESS_ISSUE: "Address issue",
  FUTURE_DELIVERY_REQUESTED: "Asked for later",
  CUSTOMER_REFUSED: "Refused",
  COD_NOT_READY: "Cash not ready",
};
export const STATUS = {
  waiting: "Waiting",
  resolved: "Resolved",
  needs_ops: "Needs the desk",
  human: "With the desk",
  closed: "Closed",
  opted_out: "Opted out",
};
export const LANGUAGE = { en: "English", hinglish: "Hinglish", hi: "Hindi", ta: "Tamil" };
export const ACTION = {
  reattempt: "New slot",
  address: "Address fixed",
  prepaid: "Online payment",
  rto: "Return confirmed",
  opt_out: "Opt-out",
};
export const EVENT = {
  "ndr.received": "Failed delivery received",
  "conversation.started": "Conversation started",
  "message.customer": "Customer wrote",
  "message.agent": "Agent wrote",
  "message.ops": "Desk wrote",
  "agent.understood": "Agent read the message",
  "pincode.checked": "Pincode checked",
  "tms.write_started": "Saving to TMS",
  "tms.write_ok": "Saved in TMS",
  "tms.write_rejected": "TMS refused the change",
  "tms.write_unknown": "TMS gave no clear answer",
  "conversation.resolved": "Resolved",
  "conversation.handoff": "Passed to the desk",
  "conversation.closed": "Closed politely",
  "conversation.saving": "Waiting for the TMS",
  "customer.opted_out": "Customer opted out",
  "reminder.sent": "Reminder sent",
  "ops.takeover": "Desk took over",
  "ops.released": "Returned to the agent",
  "ops.booked": "Desk saved a change",
  "call.ringing": "Voice call started",
  "call.answered": "Call answered",
  "call.declined": "Call declined",
  "outreach.blocked": "Not contacted",
};

export const number = (n) => Math.round(n).toLocaleString("en-IN");

export const dateTime = (t) =>
  t
    ? new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
    : "";

export function timeAgo(t) {
  const minutes = Math.round((Date.now() - t) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return dateTime(t);
}

const PREFIX = { intents: "read as", by: "by", reason: "", action: "", outcome: "", date: "", slot: "" };
const HIDDEN = ["idempotency_key", "channel", "source", "note"];

/** Turns an event's details into one short line. */
export function describe(detail = {}) {
  return Object.entries(detail)
    .filter(([key, v]) => !HIDDEN.includes(key) && v !== null && v !== "" && v?.length !== 0)
    .map(([key, v]) => {
      const value = Array.isArray(v)
        ? v.join(", ").replaceAll("_", " ")
        : (REASON[v] ?? ACTION[v] ?? LANGUAGE[v] ?? String(v));
      return `${PREFIX[key] ?? key.replaceAll("_", " ")} ${value}`.trim();
    })
    .join(", ");
}
