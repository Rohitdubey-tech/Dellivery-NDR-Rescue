/** Shows how far a shipment has got, from the failed delivery to the change saved in the TMS. */
export default function Progress({ conv, writes, messages }) {
  const changes = writes.filter((w) => w.action !== "opt_out");
  let reached = 0;
  if (messages.length) reached = 1;
  if (conv.first_reply_at) reached = 2;
  if (changes.length || conv.ctx.pending.length) reached = 3;
  if (changes.some((w) => w.status === "ok")) reached = 4;

  const third = reached === 3 && !changes.length ? "Confirming" : "Confirmed";
  return (
    <ol className="route" aria-label="Progress">
      {["Failed", "Messaged", "Replied", third, "Saved in TMS"].map((step, i) => (
        <li
          key={i}
          className={`${i <= reached ? "on" : ""} ${i === reached ? "here" : ""}`}
          style={{ "--i": i }}
          aria-current={i === reached ? "step" : undefined}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}
