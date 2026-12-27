import { useEffect } from "react";
import "../styles/welcome.css";

const REPO = "https://github.com/Rohitdubey-tech/Dellivery-NDR-Rescue";

/** The public front page. It shows no customer data, so it needs no password. */
export default function Welcome() {
  useEffect(() => {
    document.title = "Dellivery NDR Rescue";
  }, []);

  return (
    <div className="welcome">
      <header>
        <img src="/favicon.svg" alt="" width="36" height="36" />
        <strong>Dellivery NDR Rescue</strong>
      </header>

      <main>
        <section className="intro">
          <h1>Failed deliveries, fixed over chat</h1>
          <p>
            When a courier cannot deliver a parcel, this agent messages the customer in English, Hindi,
            Hinglish or Tamil. It agrees a new day, a corrected address or a return, then saves the change in
            Dellivery's transport system.
          </p>
          <div className="actions">
            {/* A normal link, not a router link: the browser asks for the password when the page loads. */}
            <a className="main" href="/inbox">
              Open the ops console
            </a>
            <a href={REPO}>View the code</a>
          </div>
          <p className="login">
            The console asks you to sign in. Any user name works. The password is in the README, under{" "}
            <a href={`${REPO}#test-logins`}>Test logins</a>.
          </p>
        </section>

        <figure>
          <img
            src="/console.png"
            width="1600"
            height="1000"
            alt="The ops console. A list of customers, one live chat, and the customer's phone beside it."
          />
          <figcaption>The desk's view, with the customer's phone beside it. Sample data.</figcaption>
        </figure>

        <section>
          <h2>Try it</h2>
          <ol>
            <li>Open the console and select a shipment marked Waiting.</li>
            <li>Select Customer's phone, then answer as the customer. Type anything, or tap a suggestion.</li>
            <li>Confirm the change. The progress line moves to Saved in TMS.</li>
          </ol>
        </section>

        <section>
          <h2>For automated tests</h2>
          <p>These need no sign-in. Send your own TMS sandbox key.</p>
          <ul>
            <li>
              <code>POST /api/eval/conversations</code>
            </li>
            <li>
              <code>{"POST /api/eval/conversations/{id}/messages"}</code>
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
