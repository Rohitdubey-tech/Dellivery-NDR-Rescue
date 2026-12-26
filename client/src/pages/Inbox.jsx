import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Conversation from "../components/Conversation.jsx";
import { useConsole } from "../components/ConsoleContext.jsx";
import Icon from "../components/Icon.jsx";
import ShipmentList from "../components/ShipmentList.jsx";
import SidePanel from "../components/SidePanel.jsx";
import Tiles from "../components/Tiles.jsx";
import { ops } from "../lib/api.js";
import { LANGUAGE, REASON } from "../lib/labels.js";
import { useLive } from "../lib/useLive.js";

const NO_FILTERS = { status: "contacted", source: "pilot", q: "", reason: "", brand: "", lang: "" };

export default function Inbox({ summary }) {
  const { run, ask } = useConsole();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(useLocation().state?.open ?? null);
  const [detail, setDetail] = useState(null);
  const pages = useRef(1);
  const openRef = useRef(openId);
  openRef.current = openId;

  const loadList = useCallback(async () => {
    const active = Object.entries(filters).filter(([, v]) => v);
    const fetchPage = (_, i) =>
      ops(`shipments?${new URLSearchParams([...active, ["offset", String(i * 50)]])}`);
    const results = await Promise.all(Array.from({ length: pages.current }, fetchPage));
    setList({ total: results[0].total, rows: results.flatMap((r) => r.rows) });
  }, [filters]);

  const loadDetail = useCallback(async (id = openRef.current) => {
    if (!id) return;
    const next = await ops(`conversations/${id}`);
    if (openRef.current === id) setDetail(next); // ignore a slow answer for a chat we have left
  }, []);

  useEffect(() => {
    pages.current = 1;
    const timer = setTimeout(() => run(loadList), filters.q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadList, filters.q, run]);

  useEffect(() => {
    run(() => loadDetail(openId));
  }, [openId, loadDetail, run]);

  useLive(
    "/api/ops/live",
    (changed) => {
      run(loadList);
      if (changed.has(openRef.current)) run(loadDetail);
    },
    400,
  );

  // J and K move through the list.
  useEffect(() => {
    const onKey = (e) => {
      const step = { j: 1, k: -1 }[e.key];
      if (!step || e.metaKey || e.ctrlKey || e.target.matches("input, textarea, select")) return;
      const chats = list?.rows.filter((r) => r.conv) ?? [];
      const at = chats.findIndex((r) => r.conv.id === openId);
      const next = chats[Math.max(0, Math.min(chats.length - 1, at + step))];
      if (next) setOpenId(next.conv.id);
      document.querySelector("#rows [aria-current]")?.scrollIntoView({ block: "nearest" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [list, openId]);

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));

  const openRow = (row) => {
    if (row.conv) return setOpenId(row.conv.id);
    ask({
      title: `Message ${row.name}?`,
      text: `The agent will start a chat about the ${row.brand} order.`,
      submit: "Start chat",
      onSubmit: () => startChat("start", { awb: row.awb }),
    });
  };
  const startChat = (path, body) =>
    run(async () => {
      const { id } = await ops(path, body);
      setFilters(NO_FILTERS);
      setOpenId(id);
    });
  const newTest = () =>
    ask({
      title: "New test NDR",
      text: "Creates a failed delivery in the TMS sandbox and starts its conversation.",
      submit: "Create",
      onSubmit: (values) => startChat("test-ndr", values),
      children: (
        <>
          <label>
            Failure reason
            <select name="reason_code">
              {Object.entries(REASON).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select name="language">
              {["en", "hi", "ta"].map((value) => (
                <option key={value} value={value}>
                  {LANGUAGE[value]}
                </option>
              ))}
            </select>
          </label>
        </>
      ),
    });
  const showMore = () => {
    pages.current += 1;
    run(loadList);
  };

  const current = detail?.conv.id === openId ? detail : null;
  return (
    <section className={`view inbox ${openId ? "open" : ""}`}>
      {summary && <Tiles metrics={summary.metrics} onStatus={(s) => setFilter("status", s)} />}
      <div className="panes">
        <ShipmentList
          list={list}
          filters={filters}
          setFilter={setFilter}
          brands={summary?.brands ?? []}
          openId={openId}
          onOpen={openRow}
          onMore={showMore}
          onNew={newTest}
        />
        <section className="talk" aria-label="Conversation">
          <div id="talk">
            {current ? (
              <Conversation
                key={openId}
                detail={current}
                reload={loadDetail}
                onBack={() => setOpenId(null)}
              />
            ) : (
              !openId && (
                <div className="empty">
                  <Icon name="parcel" />
                  <p>Choose a shipment to see its conversation. Press J and K to move through the list.</p>
                </div>
              )
            )}
          </div>
        </section>
        <SidePanel detail={current} reload={loadDetail} />
      </div>
    </section>
  );
}
