import { useCallback, useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { ConsoleProvider, useConsole } from "../components/ConsoleContext.jsx";
import Icon from "../components/Icon.jsx";
import { ops } from "../lib/api.js";
import { timeAgo } from "../lib/labels.js";
import { useLive } from "../lib/useLive.js";
import "../styles/console.css";
import Brands from "./Brands.jsx";
import Inbox from "./Inbox.jsx";
import Insights from "./Insights.jsx";

function syncStatus({ connected, sync }) {
  if (!connected) return "No TMS key is set. Only automated tests will work.";
  if (sync.lastError) return `Sync failed: ${sync.lastError}`;
  if (sync.running) return "Syncing with the TMS";
  return sync.lastOk ? `Synced ${timeAgo(sync.lastOk)}` : "";
}

function ThemeButton() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  return (
    <button title="Switch theme" aria-pressed={theme === "dark"} onClick={toggle}>
      <Icon name="moon" />
      <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
    </button>
  );
}

function Shell() {
  const { run, notify } = useConsole();
  const [summary, setSummary] = useState(null);
  const load = useCallback(() => run(async () => setSummary(await ops("summary"))), [run]);

  useEffect(() => {
    document.title = "NDR desk";
    load();
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, [load]);
  useLive("/api/ops/live", load, 400);

  const syncNow = () =>
    run(async () => {
      await ops("sync", {});
      notify("Sync started. All pages take about 3 minutes because of the TMS limit.");
      await load();
    });
  const waiting = summary?.metrics.needs_ops;
  const status = summary ? syncStatus(summary) : "";

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <div className="brand">
          <Icon name="parcel" />
          <span>NDR desk</span>
        </div>
        <NavLink to="/inbox" title="Inbox">
          <Icon name="inbox" />
          <span>Inbox</span>
          {waiting > 0 && <b aria-label={`${waiting} need the desk`}>{waiting}</b>}
        </NavLink>
        <NavLink to="/insights" title="Insights">
          <Icon name="chart" />
          <span>Insights</span>
        </NavLink>
        <NavLink to="/brands" title="Brands">
          <Icon name="tune" />
          <span>Brands</span>
        </NavLink>
        <div className="grow" />
        <p id="sync" role="status">
          {status}
        </p>
        <button id="refresh" className={summary?.sync.running ? "busy" : ""} title={status} onClick={syncNow}>
          <Icon name="sync" />
          <span>Sync TMS</span>
        </button>
        <ThemeButton />
      </nav>
      <main>
        <Routes>
          <Route path="/inbox" element={<Inbox summary={summary} />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/brands" element={<Brands />} />
        </Routes>
      </main>
    </div>
  );
}

export default function Console() {
  return (
    <ConsoleProvider>
      <Shell />
    </ConsoleProvider>
  );
}
