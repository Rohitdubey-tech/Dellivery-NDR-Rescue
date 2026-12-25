import Icon from "../components/Icon.jsx";

function statusText(chat, words) {
  if (chat.opted_out) return words.optedOut;
  if (chat.outcome === "rto") return words.returning;
  if (chat.booked) {
    const day = new Date(`${chat.booked.date}T12:00`).toLocaleDateString(words.locale, {
      weekday: "long",
      day: "numeric",
      month: "short",
    });
    return `${words.booked} ${day}, ${words.slots[chat.booked.slot]}`;
  }
  if (chat.with_desk) return words.desk;
  return chat.saved ? words.saved : words.wait;
}

function progress(chat) {
  if (chat.outcome === "rto") return 0;
  if (chat.booked) return 78;
  if (chat.saved) return 60;
  return chat.messages.some((m) => m.author === "customer") ? 38 : 14;
}

/** The delivery card at the top of the chat, with a van that moves forward. */
export default function Tracker({ chat, words }) {
  const at = `${progress(chat)}%`;
  return (
    <section id="card" aria-label="Your delivery">
      <div>
        <strong>
          {chat.brand}: {chat.item}
        </strong>
        <span>₹{chat.amount}</span>
      </div>
      <p>{statusText(chat, words)}</p>
      <div className="track" aria-hidden="true">
        <i id="c-bar" style={{ width: at }} />
        <Icon name="van" id="c-van" style={{ left: at }} />
      </div>
    </section>
  );
}
