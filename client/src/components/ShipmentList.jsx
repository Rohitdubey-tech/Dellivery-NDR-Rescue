import { useEffect, useRef } from "react";
import { LANGUAGE, number, REASON, STATUS } from "../lib/labels.js";
import Icon from "./Icon.jsx";

const TABS = [
  ["contacted", "All"],
  ["attention", "Needs desk"],
  ["waiting", "Waiting"],
  ["resolved", "Resolved"],
  ["closed", "Closed"],
  ["opted_out", "Opted out"],
  ["queued", "New"],
];
const initials = (name) =>
  name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

function Select({ label, value, onChange, options }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** The left column: search, filters and the list of customers. */
export default function ShipmentList({ list, filters, setFilter, brands, openId, onOpen, onMore, onNew }) {
  const search = useRef(null);
  const all = (text, map) => [["", text], ...Object.entries(map)];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.target.matches("input, textarea, select")) return;
      e.preventDefault();
      search.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <section className="list" aria-label="Shipments">
      <div className="filters">
        <div className="searchrow">
          <label className="search">
            <Icon name="search" />
            <input
              ref={search}
              type="search"
              placeholder="Search name or AWB"
              aria-label="Search name or AWB"
              value={filters.q}
              onChange={(e) => setFilter("q", e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && e.target.blur()}
            />
            <kbd>/</kbd>
          </label>
          <button className="square" aria-label="New test NDR" data-tip="New test NDR" onClick={onNew}>
            <Icon name="plus" />
          </button>
        </div>
        <div className="tabs" role="group" aria-label="Status">
          {TABS.map(([value, text]) => (
            <button
              key={value}
              aria-pressed={filters.status === value}
              onClick={() => setFilter("status", value)}
            >
              {text}
            </button>
          ))}
        </div>
        <div className="selects">
          <Select
            label="Failure reason"
            value={filters.reason}
            onChange={(v) => setFilter("reason", v)}
            options={all("All reasons", REASON)}
          />
          <Select
            label="Brand"
            value={filters.brand}
            onChange={(v) => setFilter("brand", v)}
            options={[["", "All brands"], ...brands.map((b) => [b, b])]}
          />
          <Select
            label="Language"
            value={filters.lang}
            onChange={(v) => setFilter("lang", v)}
            options={all("All languages", LANGUAGE)}
          />
          <Select
            label="Source"
            value={filters.source}
            onChange={(v) => setFilter("source", v)}
            options={[
              ["pilot", "Pilot"],
              ["eval", "Automated tests"],
            ]}
          />
        </div>
      </div>
      {list && (
        <p id="count">
          {list.total ? `${number(list.total)} shipments` : "No shipments match these filters."}
        </p>
      )}
      <ul id="rows">
        {!list && [1, 2, 3, 4, 5, 6].map((i) => <li key={i} className="load" />)}
        {list?.rows.map((row) => (
          <li key={row.conv?.id ?? row.awb}>
            <button
              data-status={row.conv?.status}
              aria-current={row.conv && row.conv.id === openId ? true : undefined}
              onClick={() => onOpen(row)}
            >
              <span className="ava" aria-hidden="true">
                {initials(row.name)}
              </span>
              <span className="top">
                <strong>{row.name}</strong>
                <span className={`tag ${row.conv?.status ?? ""}`}>
                  {row.conv ? STATUS[row.conv.status] : "Start"}
                </span>
              </span>
              <span className="last">
                {row.conv?.last ?? `${row.brand}, ${REASON[row.reason] ?? row.reason}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list && list.rows.length < list.total && (
        <button id="more" onClick={onMore}>
          Show more
        </button>
      )}
    </section>
  );
}
