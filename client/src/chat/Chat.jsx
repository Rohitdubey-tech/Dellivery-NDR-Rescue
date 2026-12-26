import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import { request } from "../lib/api.js";
import { useLive } from "../lib/useLive.js";
import "../styles/chat.css";
import Tracker from "./Tracker.jsx";
import VoiceCall from "./VoiceCall.jsx";
import { WORDS } from "./words.js";

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function Header({ brand }) {
  return (
    <header>
      <div className="mark">
        <Icon name="parcel" />
      </div>
      <div>
        <h1>Dellivery</h1>
        <p>{brand ? `Your ${brand} order` : "Delivery support"}</p>
      </div>
    </header>
  );
}

function Bubble({ message: m, fresh }) {
  return (
    <div className={`b ${m.author} ${fresh ? "fresh" : ""}`}>
      {m.author === "ops" && <span className="who">Delivery team</span>}
      {m.text}
      <time>
        {clock(m.at)}
        {m.author === "customer" && " ✓✓"}
      </time>
    </div>
  );
}

/** The customer's chat page. */
export default function Chat() {
  const api = `/api/chat/${encodeURIComponent(useParams().token)}`;
  const [chat, setChat] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [onCall, setOnCall] = useState(false);
  const [note, setNote] = useState("");
  const log = useRef(null);
  const firstSeen = useRef(null); // newest message when the page opened, so only later ones animate

  const load = useCallback(async () => {
    try {
      const next = await request(api);
      firstSeen.current ??= next.messages.at(-1)?.id ?? 0;
      setChat(next);
      setNote("");
      if (next.ringing) setOnCall(true);
    } catch (e) {
      const offline = e instanceof TypeError;
      setNote(offline ? "You are offline. Messages will appear when you reconnect." : e.message);
    }
  }, [api]);

  useEffect(() => void load(), [load]);
  useLive(`${api}/live`, load);

  const words = WORDS[chat?.lang] ?? WORDS.en;
  useEffect(() => {
    document.title = "Dellivery chat";
    document.documentElement.lang = words.html;
  }, [words]);
  useEffect(() => {
    const toEnd = () => log.current?.scrollTo(0, log.current.scrollHeight);
    toEnd();
    document.fonts.ready.then(toEnd); // text can get taller once its font arrives
  }, [chat, sending]);

  /** Sends a message. Returns an error message if it failed. */
  async function send(message, channel = "chat") {
    setSending(true);
    let error = "";
    try {
      await request(`${api}/messages`, { text: message, channel });
      await load();
    } catch (e) {
      error = `Not sent. ${e.message}`;
      if (channel === "chat") {
        setText(message);
        setNote(error);
      }
    }
    setSending(false);
    return error;
  }
  const submit = (e) => {
    e?.preventDefault();
    const message = text.trim();
    if (!message || sending) return;
    setText("");
    send(message);
  };
  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };
  const answerCall = async (accept) => {
    await request(`${api}/call`, { accept }).catch(() => {});
    await load();
  };

  return (
    <main>
      <Header brand={chat?.brand} />
      {chat && <Tracker chat={chat} words={words} />}
      <div id="log" role="log" aria-live="polite" ref={log}>
        {chat?.messages.map((m) => (
          <Bubble key={m.id} message={m} fresh={m.id > firstSeen.current} />
        ))}
        {sending && !chat.with_desk && (
          <div className="b dots fresh" aria-label="Typing">
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
      {note && (
        <p id="note" role="status">
          {note}
        </p>
      )}
      <div id="chips" role="group" aria-label="Quick replies">
        {!sending &&
          chat?.suggestions.map((s, i) => (
            <button key={s} type="button" style={{ "--i": i }} onClick={() => send(s)}>
              {s}
            </button>
          ))}
      </div>
      {chat && !chat.opted_out && (
        <form onSubmit={submit}>
          <textarea
            rows={1}
            maxLength={2000}
            aria-label="Message"
            placeholder={words.placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button aria-label="Send" disabled={sending}>
            <Icon name="send" />
          </button>
        </form>
      )}
      {onCall && chat && (
        <VoiceCall
          chat={chat}
          words={words}
          onAnswer={answerCall}
          onSend={send}
          onEnd={() => setOnCall(false)}
        />
      )}
    </main>
  );
}
