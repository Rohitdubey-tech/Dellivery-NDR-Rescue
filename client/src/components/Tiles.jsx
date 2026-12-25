import { useNavigate } from "react-router-dom";
import { number } from "../lib/labels.js";
import CountUp from "./CountUp.jsx";

const duration = (m) => (m < 1 ? "< 1 min" : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);

/** The six headline figures. Each one opens the list or view behind it. */
export default function Tiles({ metrics: m, onStatus }) {
  const navigate = useNavigate();
  const insights = () => navigate("/insights");
  const replied = m.contacted ? `${Math.round((m.replied / m.contacted) * 100)}% of contacted` : "";
  const tiles = [
    ["Rescued", m.rescued_pct, (v) => `${Math.round(v)}%`, `${m.rescued} fixes saved`, insights, "hero"],
    ["Contacted", m.contacted, number, `of ${number(m.open)} open`, () => onStatus("contacted")],
    ["Replied", m.replied, number, replied, insights],
    [
      "Needs the desk",
      m.needs_ops,
      number,
      "open these first",
      () => onStatus("attention"),
      m.needs_ops ? "alert" : "",
    ],
    ["Median resolve time", m.median_minutes, duration, "target under 2 h", () => onStatus("resolved")],
    ["Cost per rescue", m.cost_per_rescue_inr, (v) => `₹${v.toFixed(2)}`, "estimated", insights],
  ];
  return (
    <div className="tiles" aria-label="Pilot metrics">
      {tiles.map(([label, value, format, hint, onClick, style = ""]) => (
        <button key={label} className={`tile ${style}`} onClick={onClick}>
          <span>{label}</span>
          <b>{value === null ? "None yet" : <CountUp value={value} format={format} />}</b>
          <span>{hint}</span>
        </button>
      ))}
    </div>
  );
}
