import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ops } from "../lib/api.js";
import { dateTime, LANGUAGE, STATUS } from "../lib/labels.js";
import { useConsole } from "./ConsoleContext.jsx";
import Icon from "./Icon.jsx";
import Progress from "./Progress.jsx";

const AUTHOR = { customer: "Customer", agent: "Agent", ops: "Desk" };

function Messages({ messages }) {
  const box = useRef(null);
  const atBottom = useRef(true);
  const seen = useRef(messages.at(-1)?.id ?? 0); // only newer messages animate

  useLayoutEffect(() => {
    if (atBottom.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages.length]);
  const onScroll = ({ target: t }) => (atBottom.current = t.scrollHeight - t.scrollTop - t.clientHeight < 80);

  return (
    <div className="msgs" ref={box} onScroll={onScroll}>
      {messages.map((m) => (
        <div key={m.id} className={`b ${m.author} ${m.id > seen.current ? "fresh" : ""}`}>
          {m.text}
          <small>
            {AUTHOR[m.author]}
            {m.channel === "voice" && " by voice"}, {dateTime(m.at)}
          </small>
        </div>
      ))}
    </div>
  );
}

function ReplyBox({ conv, name, quickReplies, onSend }) {
  const [text, setText] = useState("");
  const input = useRef(null);

  const send = async (e) => {
    e?.preventDefault();
    if (text.trim() && (await onSend(text.trim()))) setText("");
  };
  const use = (reply) => {
    setText(reply);
    input.current.focus();
  };
  return (
    <form className="reply" onSubmit={send}>
      <div className="quick" aria-label="Ready-made replies">
        {quickReplies.map((q) => (
          <button type="button" key={q.label} onClick={() => use(q.text)}>
            {q.label}
          </button>
        ))}
      </div>
      <div>
        <textarea
          ref={input}
          rows={2}
          aria-label="Reply"
          placeholder={`Write to ${name.split(" ")[0]} in ${LANGUAGE[conv.lang]}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && send()}
        />
        <button className="main">
          Send
          <Icon name="send" />
        </button>
      </div>
    </form>
  );
}

/** The middle column: one customer's chat and the desk's controls. */
export default function Conversation({ detail, onBack, reload }) {
  const { run, notify } = useConsole();
  const [busy, setBusy] = useState(false);
  const { conv, shipment, messages, writes } = detail;
  const human = conv.mode === "human";
  const optedOut = conv.status === "opted_out";
  const status = human ? "human" : conv.status;
  const name = shipment.customer.name;

  useEffect(() => setBusy(false), [detail]);

  /** Runs a desk action, then reloads the chat. Returns true if it worked. */
  const act = (action, body = {}) =>
    run(async () => {
      setBusy(true);
      try {
        const { result } = await ops(`conversations/${conv.id}/${action}`, body);
        if (result === "skipped") notify("No reminder sent. This chat is not waiting for the customer.");
        await reload();
        return true;
      } finally {
        setBusy(false);
      }
    });

  return (
    <>
      <div className="bar">
        <div className="who">
          <button id="back" aria-label="Back to the list" onClick={onBack}>
            <Icon name="back" />
          </button>
          <h2>{name}</h2>
          <span className={`tag ${status}`}>{STATUS[status]}</span>
          {!human && conv.status === "waiting" && (
            <button disabled={busy} onClick={() => act("remind")}>
              <Icon name="bell" />
              {conv.reminded_at ? "Pass to desk" : "Remind"}
            </button>
          )}
          {!optedOut && (
            <button disabled={busy || conv.ringing} onClick={() => act("call")}>
              <Icon name="phone" />
              {conv.ringing ? "Ringing" : "Call"}
            </button>
          )}
          {!optedOut && human && (
            <button disabled={busy} onClick={() => act("release")}>
              <Icon name="sync" />
              Return to agent
            </button>
          )}
          {!optedOut && !human && (
            <button className="main" disabled={busy} onClick={() => act("takeover")}>
              <Icon name="person" />
              Take over
            </button>
          )}
        </div>
        {!optedOut && <Progress conv={conv} writes={writes} messages={messages} />}
      </div>
      {conv.handoff_reason && !optedOut && <p className="why">{conv.handoff_reason}</p>}
      {messages.length ? (
        <Messages messages={messages} />
      ) : (
        <p className="empty">
          {optedOut ? "This customer opted out, so no messages were sent." : "No messages yet."}
        </p>
      )}
      {human && !optedOut && (
        <ReplyBox
          conv={conv}
          name={name}
          quickReplies={detail.quick_replies}
          onSend={(text) => act("reply", { text })}
        />
      )}
    </>
  );
}
