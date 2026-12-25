import { useEffect, useRef } from "react";

/**
 * One live connection per address, shared by every component on the page.
 * Browsers allow only six connections per site over HTTP/1.1, so each one matters.
 */
const channels = new Map();

function openChannel(url) {
  const channel = { listeners: new Set(), source: null };
  const connect = () => {
    if (document.hidden || channel.source) return;
    channel.source = new EventSource(url);
    channel.source.onmessage = (e) => channel.listeners.forEach((l) => l(JSON.parse(e.data).id));
    channel.source.onopen = () => channel.listeners.forEach((l) => l(null)); // catch up after a gap
  };
  const disconnect = () => {
    channel.source?.close();
    channel.source = null;
  };
  // A hidden tab gives its connection back, then catches up when it is shown again.
  const onVisibility = () => (document.hidden ? disconnect() : connect());
  document.addEventListener("visibilitychange", onVisibility);
  channel.close = () => {
    document.removeEventListener("visibilitychange", onVisibility);
    disconnect();
  };
  connect();
  return channel;
}

/** Calls onChange with the ids that changed. Changes that arrive together trigger one call. */
export function useLive(url, onChange, wait = 0) {
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    if (!channels.has(url)) channels.set(url, openChannel(url));
    const channel = channels.get(url);
    const changed = new Set();
    let timer = null;
    const listener = (id) => {
      if (id) changed.add(id);
      timer ??= setTimeout(() => {
        timer = null;
        latest.current(new Set(changed));
        changed.clear();
      }, wait);
    };
    channel.listeners.add(listener);

    return () => {
      clearTimeout(timer);
      channel.listeners.delete(listener);
      if (channel.listeners.size) return;
      channel.close();
      channels.delete(url);
    };
  }, [url, wait]);
}
