import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useConsole } from "../components/ConsoleContext.jsx";
import { ops } from "../lib/api.js";
import { ACTION, describe, EVENT, LANGUAGE, number, REASON, timeAgo } from "../lib/labels.js";
import { useLive } from "../lib/useLive.js";

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

function Panel({ title, note, size = "", children }) {
  return (
    <section className={`panel ${size}`}>
      <h2>{title}</h2>
      <p>{note}</p>
      {children}
    </section>
  );
}

/** Horizontal bars. `data` is a list of [label, count]. */
function Bars({ data, total, unit }) {
  const max = Math.max(1, ...data.map(([, n]) => n));
  return (
    <div className="bars">
      {data.map(([label, n], i) => (
        <div
          key={label}
          className="row"
          tabIndex={0}
          data-tip={`${number(n)} of ${number(total)} ${unit} (${percent(n, total)}%)`}
          style={{ "--i": i, "--w": `${(n / max) * 100}%` }}
        >
          <span>{label}</span>
          <div>
            <i />
          </div>
          <b>{number(n)}</b>
        </div>
      ))}
    </div>
  );
}

function RescueTable({ rows, names }) {
  if (!rows.length) return <p>No conversations yet.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th />
          <th>Contacted</th>
          <th>Replied</th>
          <th>Rescued</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.k}>
            <td>{names[r.k] ?? r.k}</td>
            <td>{r.contacted}</td>
            <td>{r.replied}</td>
            <td>
              {r.rescued} ({percent(r.rescued, r.contacted)}%)
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Insights() {
  const { run } = useConsole();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const load = useCallback(() => run(async () => setData(await ops("insights"))), [run]);
  useEffect(() => void load(), [load]);
  useLive("/api/ops/live", load, 1500);

  const m = data?.metrics;
  const changes = data?.actions.reduce((sum, a) => sum + a.n, 0);
  return (
    <section className="view page">
      <h1>Insights</h1>
      {data && (
        <div id="insights">
          <Panel size="wide" title="From failure to rescue" note="Pilot customers at each stage">
            <Bars
              total={m.contacted}
              unit="contacted customers"
              data={[
                ["Contacted", m.contacted],
                ["Replied", m.replied],
                ["Resolved", m.resolved],
                ["Rescued", m.rescued],
              ]}
            />
          </Panel>
          <Panel
            size="slim"
            title="What it is worth"
            note="If every rescued parcel is delivered, at ₹150 to ₹200 per return"
          >
            <div className="value">
              <div>
                <b>
                  ₹{number(m.rescued * 150)} to ₹{number(m.rescued * 200)}
                </b>
                <span>return freight avoided</span>
              </div>
              <div>
                <b>₹{m.cost_inr.toFixed(2)}</b>
                <span>estimated spend so far</span>
              </div>
            </div>
            <p>
              {m.rto} returned, {m.opted_out} opted out, {number(m.llm_calls)} AI model calls.
            </p>
          </Panel>
          <Panel title="Why deliveries fail" note="All open failures in the TMS">
            <Bars
              total={m.open}
              unit="open failures"
              data={m.reasons.map((r) => [REASON[r.k] ?? r.k, r.n])}
            />
          </Panel>
          <Panel title="Changes saved in the TMS" note="One shipment can have more than one change">
            {changes ? (
              <Bars
                total={changes}
                unit="changes"
                data={data.actions.map((a) => [ACTION[a.k] ?? a.k, a.n])}
              />
            ) : (
              <p>No changes saved yet.</p>
            )}
          </Panel>
          <Panel title="By language" note="Rescued as a share of contacted">
            <RescueTable rows={data.by_language} names={LANGUAGE} />
          </Panel>
          <Panel title="By failure reason" note="Rescued as a share of contacted">
            <RescueTable rows={data.by_reason} names={REASON} />
          </Panel>
          <Panel size="full" title="Latest activity" note="Select a line to open its chat">
            <ul className="feed">
              {data.activity.map((a) => (
                <li key={a.id}>
                  <button onClick={() => navigate("/inbox", { state: { open: a.conv_id } })}>
                    <span>
                      {a.name}, {a.brand}:{" "}
                      {[(EVENT[a.type] ?? a.type).toLowerCase(), describe(a.detail)]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                    <small>{timeAgo(a.at)}</small>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </section>
  );
}
