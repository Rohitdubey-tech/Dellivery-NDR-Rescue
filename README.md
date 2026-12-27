# Dellivery NDR Rescue

**An AI agent that rescues failed deliveries on chat, before they turn into costly returns.**

When a courier cannot deliver a parcel, the agent messages the customer in English, Hindi, Hinglish or Tamil. It finds out what went wrong, fixes it, and saves the result in Dellivery's transport system. A person can step in at any time.

**Live app:** https://dellivery-ndr-rescue-hiq1.onrender.com (sign-in details are under [Test logins](#test-logins))

![The ops console next to the customer's phone. The customer picks a day and time, confirms, and the booking is saved.](docs/images/demo.gif)

*The desk's view, with the customer's phone beside it. All screenshots use sample data and a local mock of the transport system.*

**Contents:** [The problem](#the-problem) · [What it does](#what-it-does) · [Screenshots](#screenshots) · [Try it](#try-it-in-2-minutes) · [How it works](#how-it-works) · [Safety](#safety) · [Test results](#test-results) · [For reviewers](#for-reviewers) · [Feature status](#feature-status) · [Setup and API](#setup) · [AI usage log](#ai-usage-log) · [Known limits](#known-limits)

## The problem

Dellivery ships for 2,000 online brands. About 18% of its cash-on-delivery parcels fail on the first attempt. Each failure that becomes a return costs the brand ₹150 to ₹200.

Today, 40 people call customers from a spreadsheet. They reach about 35% of them, usually after the parcel is already on its way back.

Three terms used on this page:

| Term | Meaning |
|---|---|
| **NDR** | Non-delivery report: the record of a failed delivery and its reason |
| **TMS** | Transport management system: Dellivery's own system, which couriers work from |
| **RTO** | Return to origin: the parcel goes back to the brand |

## What it does

| Why it failed | What the agent does | What it saves in the TMS |
|---|---|---|
| Customer not reachable | Asks for a day and a time slot | New delivery slot |
| Customer asked for later | Asks for a day and a time slot | New delivery slot |
| Address problem | Collects the house number, landmark and pincode, and checks that Dellivery serves the pincode | Corrected address |
| Cash not ready | Offers online payment or a new day | Switch to online payment, or a new slot |
| Refused, or "I never ordered this" | Asks once, without arguing | Return confirmed |

It also knows what to do when a chat goes off course:

| The customer | The agent |
|---|---|
| Writes STOP | Opts them out at once, confirms once, and never messages again |
| Asks for a discount or refund | Says it cannot offer one, then goes back to the delivery |
| Is abusive | Apologises, offers help, and closes the chat |
| Talks about something else | Steers back to the delivery |
| Asks for a person | Hands the chat to the desk |
| Does not reply | Sends one reminder, then hands over to the desk and rings the customer once |

## Screenshots

### Customer chat

Customers type or tap an answer. Replies come in their own language and script.

| Hindi: fixing an address | Tamil: booking a slot | Voice call: speak or tap |
|:---:|:---:|:---:|
| ![Hindi chat. The agent rejects a 5-digit pincode, then saves the corrected address.](docs/images/chat-hindi.png) | ![Tamil chat. The customer asks for tomorrow evening and confirms the booking.](docs/images/chat-tamil.png) | ![A voice call screen with days to tap, a Hang up button and a Speak button.](docs/images/voice-call.png) |

### Ops console: Inbox

Every conversation is live. The progress line shows how far each one has got, and the timeline records every step.

![A resolved Hindi conversation with shipment details and a timeline on the right.](docs/images/timeline.png)

### Human takeover

The desk can take over any chat, use ready-made replies in the customer's language, and book a slot. If someone types a promise of money, it is blocked.

![A desk worker's message offering 10% off is blocked with a warning.](docs/images/takeover.png)

### Insights

![Insights view with a funnel, reasons for failure, estimated savings and results by language.](docs/images/insights.png)

<details>
<summary><b>More: brand settings and dark mode</b></summary>

Each brand has its own tone, allowed actions and languages.

![Brand settings cards with options for tone, actions and languages.](docs/images/brands.png)

![The inbox in dark mode.](docs/images/dark.png)

</details>

## Try it in 2 minutes

You need [Node.js](https://nodejs.org) 22 or later. No keys, accounts or database are needed. The first run downloads a temporary MongoDB, so it takes a little longer.

```bash
npm install
npm run demo
```

Open http://localhost:3000/inbox, then:

1. Select a shipment marked **Waiting**.
2. Select **Customer's phone** on the right.
3. Answer as the customer. Type anything, or tap a suggestion.
4. Watch the desk view update and the change reach **Saved in TMS**.

Messages to try: `kal shaam ko aa jao`, `मुझे नहीं चाहिए`, `Give me 20% off`, `STOP`.

The demo keeps its data in memory, so it starts fresh each time. It uses a mock TMS that fails on purpose: some requests return errors, and some saved changes lose their response. It starts with 12 made-up shipments. If you unzip the pilot pack into `data/pack/`, it loads all 2,000.

## How it works

This is a **MERN** app in plain JavaScript: **M**ongoDB, **E**xpress, **R**eact and **N**ode.js.

```mermaid
flowchart LR
  TMS[("Dellivery TMS")]
  subgraph App["Express server"]
    S["Scheduler<br/>finds failed deliveries"]
    O["Orchestrator<br/>decides the next step"]
    U["Understanding<br/>rules, then Claude if unclear"]
    L["Write ledger<br/>saves each change once"]
  end
  M[("MongoDB")]
  C["Customer<br/>React chat"]
  D["NDR desk<br/>React console"]
  TMS -->|"polling and webhook"| S --> O
  O <--> C
  O <--> U
  O --> L -->|"idempotent writes"| TMS
  O <-->|"live view and takeover"| D
  App --- M
```

1. **Find.** The scheduler reads open NDRs from the TMS page by page. The webhook is only a hint, because it is known to drop events.
2. **Understand.** Rules read clear messages. If a message is unclear and a Claude key is set, Claude labels it, with personal data masked first. Claude never writes to the customer.
3. **Decide.** The orchestrator asks for whatever is missing, then repeats the exact day, address or change back to the customer.
4. **Confirm and save.** Nothing is saved until the customer says yes. STOP is the exception and takes effect at once.
5. **Show.** The console updates live for the desk.

### Why a parcel is never booked twice

The TMS sometimes saves a change but loses the response. A simple retry would book the courier twice. Here is what happens instead:

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as Agent
  participant L as Write ledger
  participant T as TMS
  C->>A: Yes, correct
  A->>L: Record the change and its key
  L->>T: Book the slot (key K)
  T--xL: Saved, but the response is lost
  L->>T: Try again (same key K)
  T-->>L: Already saved, here is the result
  L-->>A: Done
  A-->>C: Your delivery is booked
```

MongoDB adds a second lock: a unique index refuses a second live booking for the same failed delivery, even if two servers run at once. The agent also checks the TMS for an existing booking first. If the customer later wants a different slot, the desk handles it. If the TMS stays down, the customer is told the change is **not confirmed yet**, and a queue finishes it later.

### Main design choices

| Choice | Why | Cost |
|---|---|---|
| Replies are fixed sentences, not written by AI | The agent cannot promise a discount | Less flexible wording |
| Rules first, Claude for unclear messages | Fast, cheap, and works if the AI service is down | Rules need upkeep |
| Confirm before every save | A wrong booking wastes a courier trip | One extra message |
| Web chat instead of WhatsApp | No approval wait during a 5-day pilot | Reply rates may differ on WhatsApp |

## Safety

- **Personal data:** phone numbers, names, pincodes and recognised addresses are masked before any AI call. Logs contain no message text.
- **No false promises:** every agent reply comes from an approved list. Desk messages that promise a refund, discount or free delivery are blocked.
- **Opt-out:** STOP blocks the phone number across all its shipments, here first and then in the TMS. The agent also checks the TMS before every first message, so an opt-out survives even if our database is lost.
- **Keys:** TMS keys stay in memory. The database holds only a hash of them.

## Test results

| Check | Result |
|---|---|
| Automated tests | 253 of 253 pass |
| The 300 sample conversations, on a mock TMS with 10% errors and 30% lost responses | 300 of 300 pass ([report](docs/eval-report.md)) |
| Conversations on the real TMS sandbox | 8 of 8 pass |
| 40 bookings at once, with 60% of responses lost and 20% errors | Each booked exactly once |

**How does it do on messages it has never seen?** The rules were built with the 300 samples in view, so that score is flattering. We also wrote new conversations and scored each batch before changing anything:

| New conversations, rules only | First-try score |
|---|---|
| Everyday phrasings | 45 of 47 |
| More phrasings | 25 of 29 |
| Typos, mixed languages, changed minds | 75 of 91 |
| A second batch like it | 36 of 49 |

Every miss was fixed and kept as a test. New wording will still be missed at times. The agent then asks again, and after three unclear messages it hands over to the desk.

Claude is connected to read those unclear messages, but it has not been tested with a real key yet. None of these scores include it.

## For reviewers

The system diagram, data model and trade-offs are in [ARCHITECTURE.md](ARCHITECTURE.md).

### Test logins

| Where | User name | Password |
|---|---|---|
| [Ops console](https://dellivery-ndr-rescue-hiq1.onrender.com/inbox) | `judge` (any name works) | `ADD_JUDGE_PASSWORD_HERE` |
| Customer chat | None | Open a shipment in the console, then **Customer's phone** |
| Test hooks | None | Send your own `tms_api_key` in the request |

The first visit can take a minute if the free server was asleep.

### Feature status

| Feature | Status | Notes |
|---|---|---|
| M1 Discovery note | Done | |
| M2 TMS integration | Done | Tested on the real sandbox |
| M3 Conversation agent | Done | The live app runs on rules only, because no Claude key is set |
| M4 Write-back and timeline | Done | Tested on the real sandbox |
| M5 Ops console | Done | |
| M6 Safety | Done | |
| G1 Eval and cost per rescue | Done | The channel price is an assumption |
| G2 Settings per brand | Done | |
| Bonus: pincode check | Done | Tested on the real sandbox |
| Bonus: Hindi and Tamil script | Done | Tested on the real sandbox |
| Bonus: voice call | Partly tested | Tapping answers works. Speaking has not been tested |
| Claude for unclear messages | Built, not tested | It has never run with a real key |
| Real WhatsApp | Not built | A web chat stands in for it |

### Where to find each requirement

| Requirement | Code | How to check it |
|---|---|---|
| M1 Discovery note | [docs/discovery.md](docs/discovery.md) | 2 pages |
| M2 TMS integration | [client.js](server/src/tms/client.js), [writeback.js](server/src/writeback.js) | [tms.test.js](server/test/tms.test.js) |
| M3 Conversation agent | [src/agent/](server/src/agent/) | [hidden.test.js](server/test/hidden.test.js), [phrasings.test.js](server/test/phrasings.test.js), `npm run eval` |
| M4 Write-back and timeline | [writeback.js](server/src/writeback.js) | Open a chat, then **Details** |
| M5 Ops console | [Inbox.jsx](client/src/pages/Inbox.jsx) | Open `/inbox` |
| M6 Safety | [pii.js](server/src/agent/pii.js), [replies.js](server/src/agent/replies.js) | [safety.test.js](server/test/safety.test.js) |
| G1 Eval and cost per rescue | [eval/run.js](server/eval/run.js) | [eval-report.md](docs/eval-report.md), and **Cost per rescue** in the console |
| G2 Settings per brand | [brands.json](server/config/brands.json) | **Brands** in the console |
| Bonus: voice call | [VoiceCall.jsx](client/src/chat/VoiceCall.jsx) | Open **Customer's phone**, select **Call**, then accept |
| Bonus: pincode check | [orchestrator.js](server/src/agent/orchestrator.js) | Send an address with pincode 999999 |
| Bonus: Hindi and Tamil script | [replies.js](server/src/agent/replies.js) | Write in Hindi or Tamil |

### Test hooks

These work when `ENABLE_EVAL_HOOKS=true`.

| Request | Body | Returns |
|---|---|---|
| `POST /api/eval/conversations` | `{"awb", "tms_api_key"}` | `{"conversation_id", "messages": [{"text"}]}` |
| `POST /api/eval/conversations/{id}/messages` | `{"text"}` | `{"messages": [{"text"}]}` |

```bash
curl -X POST http://localhost:3000/api/eval/conversations \
  -H "Content-Type: application/json" \
  -d '{"awb": "YOUR_AWB", "tms_api_key": "YOUR_KEY"}'
```

The message call returns after the TMS write has finished, or after about 75 seconds if the TMS keeps failing. `messages` is empty once a customer has opted out or a person has taken over.

Shipments made with `/v1/sandbox/ndr` all share one fake phone number. In test conversations, STOP therefore blocks that shipment only.

## Setup

### Use the real TMS sandbox

You need a MongoDB: one installed on your computer, or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

```bash
npm run sandbox:key
npm run build
npm start
```

The first command creates `.env` and saves a new sandbox key in it. `.env` points to a local MongoDB. For Atlas, replace `MONGODB_URI` with your connection string. The first sync of 2,000 NDRs takes about 3 minutes because the TMS allows 30 requests a minute.

### Settings

Set these in `.env`, or on your host. [.env.example](.env.example) lists them all with their defaults.

| Setting | What it does |
|---|---|
| `MONGODB_URI` | Your MongoDB address |
| `TMS_API_KEY` | Your sandbox key |
| `ENABLE_EVAL_HOOKS` | Turns on the test hooks |
| `OPS_PASSWORD` | Protects the console. Any user name works |
| `ANTHROPIC_API_KEY` | Optional. Lets Claude read unclear messages |
| `OUTREACH_CAP` | How many customers the pilot may contact |
| `REMINDER_MINUTES`, `HANDOFF_MINUTES` | When to remind, and when to hand over |
| `AUTO_CALL` | Rings customers who never reply. On by default |

The default model is Claude Opus 5.6, which needs 30-day data retention at Anthropic. Change it with `ANTHROPIC_MODEL`.

### Commands

| Command | What it does |
|---|---|
| `npm run demo` | Builds and runs the app with the mock TMS and a temporary database |
| `npm run dev` | Same as the demo, but reloads as you edit. Opens on port 5173 |
| `npm run build` | Builds the React app |
| `npm start` | Runs the app with the real TMS and your MongoDB |
| `npm test` | Runs the automated tests |
| `npm run eval` | Plays the 300 samples. Needs the pilot pack in `data/pack/` |
| `npm run eval:live -- <app url>` | Plays 8 conversations on the real sandbox |
| `npm run format` | Formats the code |

### Deploy

One container runs everything: Express serves the API and the built React app.

1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas), add a database user, and allow your host to connect under **Network Access**.
2. Create a web service on your host from this repository. [render.yaml](render.yaml) sets it up on Render, and the [Dockerfile](Dockerfile) works on any container host.
3. Set `MONGODB_URI`, `TMS_API_KEY`, `OPS_PASSWORD` and `ENABLE_EVAL_HOOKS=true` there.

To run it on your own computer with Docker, MongoDB included:

```bash
docker compose up --build
```

### Project structure

```
client/                 React app (Vite)
  src/pages/            Welcome, Console, Inbox, Insights, Brands
  src/components/       list, conversation, side panel, dialogs
  src/chat/             customer chat, delivery tracker, voice call
server/                 Express API
  src/index.js          starts the server
  src/app.js            Express app and middleware
  src/routes/           eval hooks, chat, ops console, webhook
  src/models/           Mongoose models
  src/store.js          reads and writes to MongoDB
  src/agent/            understanding, decisions, replies, masking
  src/tms/client.js     TMS client: retries, rate limit, paging
  src/writeback.js      ledger that saves each change once
  src/scheduler.js      polling, first messages, reminders, retries
  mock/                 mock TMS and demo
  eval/  test/          evaluations and automated tests
docs/                   discovery note, code tour, walkthrough notes, eval report
```

**Built with:** React 19, Vite, Express 5, MongoDB with Mongoose, Node.js and the Claude API. All JavaScript.

## AI usage log

This project was built with heavy use of AI. Rohit set the goals, made the decisions and tested the app. Claude Code wrote the code, tests and documents from those instructions.

| Work | Tool | What the AI did | What Rohit did |
|---|---|---|---|
| Building the app | Claude Code | Wrote the server, agent, TMS client and first console | Supplied the brief and pilot pack, and approved the sandbox key |
| Design | Claude Code | Redesigned the console and chat, and added insights | Asked for a better look and more features, and tried the chat |
| Move to MERN | Claude Code | Converted TypeScript and SQLite to JavaScript, React, Express and MongoDB | Chose the stack |
| Tests | Claude Code | Wrote the automated tests and test conversations, and fixed the misses | Asked for the work to be checked against the marking scheme |
| Documents | Claude Code | Wrote this README, the architecture page and the notes in `docs/` | Asked for them |
| Deployment | Claude Code, ChatGPT | Gave setup steps and checked the live app | Set up Atlas and Render, and deployed |

**AI inside the product:** Claude can label messages the rules cannot read. It is off in the live app, and it never writes to customers.

**About the commit dates:** the app was built with AI on 27 December 2026. The commit history was split into steps afterwards, so the earlier commit dates do not show when the work was done.

## Known limits

- The customer channel is a web chat, not live WhatsApp.
- The voice call runs in the browser, not over a phone line. Speech recognition works in Chrome. Customers can tap answers in any browser.
- Run one copy of the server. Live updates and message ordering are kept in memory, not shared between copies.
- "Rescued" counts fixes saved in the TMS, not parcels delivered.
- Cost per rescue uses an assumed channel price of ₹0.20 per conversation. Set the real price with `CHANNEL_INR_PER_CONVERSATION`.

## More

- [Architecture](ARCHITECTURE.md): diagrams, data model and trade-offs
- [Discovery note](docs/discovery.md): users, metrics, scope and risks
- [Code tour](docs/code-tour.md): what to read first, and what happens when a customer writes
- [Walkthrough notes](docs/walkthrough.md): trade-offs and what to measure in week 1

Font: Anek by Ek Type, under the [SIL Open Font License](client/public/fonts/OFL.txt).
