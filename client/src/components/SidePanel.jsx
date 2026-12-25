import { useState } from "react";
import { ops } from "../lib/api.js";
import { dateTime, describe, EVENT, LANGUAGE, REASON } from "../lib/labels.js";
import { useConsole } from "./ConsoleContext.jsx";

const GOOD = ["tms.write_ok", "conversation.resolved", "ops.booked"];
const BAD = ["tms.write_rejected", "tms.write_unknown", "conversation.handoff", "customer.opted_out"];

function BookingForm({ conv, dates, reload }) {
  const { run, notify, ask } = useConsole();
  const [date, setDate] = useState(dates[0]);
  const [slot, setSlot] = useState("morning");

  const save = (action) =>
    run(async () => {
      await ops(`conversations/${conv.id}/book`, { action, date, slot });
      notify("Saved in the TMS");
      await reload();
    });
  const confirmReturn = () =>
    ask({
      title: "Return this parcel?",
      text: "It will go back to the brand. This cannot be undone here.",
      submit: "Confirm return",
      onSubmit: () => save("rto"),
    });
  const dayLabel = (d) =>
    new Date(`${d}T12:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });

  return (
    <>
      <h3>Save a change</h3>
      <div className="book">
        <select aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)}>
          {dates.map((d) => (
            <option key={d} value={d}>
              {dayLabel(d)}
            </option>
          ))}
        </select>
        <select aria-label="Slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
          <option value="morning">Morning</option>
          <option value="afternoon">Afternoon</option>
          <option value="evening">Evening</option>
        </select>
        <button className="main" onClick={() => save("reattempt")}>
          Book slot
        </button>
        <button onClick={confirmReturn}>Return parcel</button>
      </div>
    </>
  );
}

function Details({ detail, reload }) {
  const { conv, shipment: s, events, dates } = detail;
  const online = String(s.payment_mode).startsWith("PREPAID");
  const { line1, landmark, city, pincode } = s.address;
  const facts = {
    AWB: s.awb,
    Brand: s.brand,
    Item: s.items?.map((i) => i.name).join(", "),
    Amount: `₹${s.cod_amount} ${online ? "online" : "cash on delivery"}`,
    Problem: REASON[s.reason_code],
    Courier: s.courier_remark,
    Attempt: s.attempt_no,
    Phone: s.customer.phone,
    Address: [line1, landmark, city, pincode].filter(Boolean).join(", "),
    Language: LANGUAGE[conv.lang],
  };
  return (
    <div id="side">
      {conv.mode === "human" && conv.status !== "opted_out" && (
        <BookingForm conv={conv} dates={dates} reload={reload} />
      )}
      <h3>Shipment</h3>
      <dl>
        {Object.entries(facts)
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} style={{ display: "contents" }}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <h3>Timeline</h3>
      <ol className="time">
        {events.toReversed().map((e) => (
          <li key={e.id} className={GOOD.includes(e.type) ? "good" : BAD.includes(e.type) ? "bad" : ""}>
            {EVENT[e.type] ?? e.type}
            <small>{[dateTime(e.at), describe(e.detail)].filter(Boolean).join(", ")}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The right column: shipment details, or the customer's own chat running live. */
export default function SidePanel({ detail, reload }) {
  const [view, setView] = useState("details");
  return (
    <aside aria-label="Shipment details">
      <div className="switch" role="group" aria-label="Side panel">
        <button aria-pressed={view === "details"} onClick={() => setView("details")}>
          Details
        </button>
        <button aria-pressed={view === "phone"} onClick={() => setView("phone")}>
          Customer&apos;s phone
        </button>
      </div>
      {!detail && <p className="empty">Shipment details appear here.</p>}
      {detail && view === "details" && <Details key={detail.conv.id} detail={detail} reload={reload} />}
      {detail && view === "phone" && (
        <div id="phone">
          <iframe
            key={detail.conv.token}
            src={`/chat/${detail.conv.token}`}
            title="Customer's phone"
            allow="microphone"
          />
        </div>
      )}
    </aside>
  );
}
