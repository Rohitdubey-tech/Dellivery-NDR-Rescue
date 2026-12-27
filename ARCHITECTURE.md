# Architecture

Dellivery NDR Rescue messages customers whose delivery failed, agrees a fix with them, and saves that fix in Dellivery's transport system (TMS). This page covers how it is built, what it stores, and the trade-offs. For setup, see the [README](README.md).

## The system

One Node.js process serves the API and the built React app. MongoDB holds all lasting data.

```mermaid
flowchart LR
  subgraph Browser["React app"]
    Chat["Customer chat<br/>and voice call"]
    Console["Ops console"]
  end
  subgraph Server["Express server"]
    Routes["Routes<br/>chat, ops, eval, webhook"]
    Sched["Scheduler<br/>poll, outreach, remind, retry"]
    Orch["Orchestrator<br/>one turn at a time per shipment"]
    NLU["Understanding<br/>rules first"]
    Ledger["Write ledger"]
    Client["TMS client<br/>rate limit, retries, paging"]
  end
  Claude["Claude API<br/>optional, labels only"]
  DB[("MongoDB")]
  TMS[("Dellivery TMS")]
  Judge["Automated tests"]

  Chat <--> Routes
  Console <--> Routes
  Judge --> Routes
  Routes --> Orch
  Sched --> Orch
  Sched --> Client
  Orch --> NLU
  NLU -.->|"unclear text, masked"| Claude
  Orch --> Ledger --> Client <--> TMS
  Orch <--> DB
  Ledger <--> DB
```

| Part | File | Job |
|---|---|---|
| Routes | [server/src/routes/](server/src/routes/) | Customer chat, ops console, test hooks, webhook |
| Scheduler | [scheduler.js](server/src/scheduler.js) | Polls the TMS every 5 minutes. Also starts chats, sends reminders and retries writes |
| Orchestrator | [orchestrator.js](server/src/agent/orchestrator.js) | Decides the next question, confirms, then acts |
| Understanding | [nlu.js](server/src/agent/nlu.js), [dates.js](server/src/agent/dates.js), [address.js](server/src/agent/address.js) | Turns a message into intents, a date, a slot or an address |
| Claude reader | [llm.js](server/src/agent/llm.js) | Labels messages the rules cannot read |
| Replies | [replies.js](server/src/agent/replies.js) | Fixed sentences in English, Hindi, Hinglish and Tamil |
| Write ledger | [writeback.js](server/src/writeback.js) | Saves each change in the TMS at most once |
| TMS client | [client.js](server/src/tms/client.js) | Paging, retries, backoff and the 30-a-minute limit |

## One message, start to finish

1. The customer's message arrives at a chat route or a test hook.
2. The orchestrator takes a lock for that shipment, so two quick messages cannot act at the same time.
3. Rules read the message. If it is unclear and a Claude key is set, Claude labels it with personal data masked.
4. The orchestrator asks for whatever is missing, or repeats the exact change and asks for a yes.
5. After the yes, the ledger records the change, then sends it to the TMS.
6. The reply, the timeline entry and the new state are stored. Open screens update through server-sent events.

STOP skips the confirmation and takes effect at once.

### Conversation states

```mermaid
stateDiagram-v2
  [*] --> waiting: first message sent
  waiting --> resolved: change saved in the TMS
  waiting --> needs_ops: unclear, refused by the TMS, or no reply
  waiting --> closed: polite close
  waiting --> opted_out: STOP
  needs_ops --> resolved: the desk fixes it
```

This shows the main paths. A person can take over any chat, which sets `mode` to `human` and silences the agent.

## Data model

There are seven MongoDB collections. The schemas are in [server/src/models/](server/src/models/).

```mermaid
erDiagram
  SHIPMENT ||--o{ CONVERSATION : "has"
  CONVERSATION ||--o{ MESSAGE : "contains"
  CONVERSATION ||--o{ WRITE : "causes"
  SHIPMENT ||--o{ EVENT : "timeline"
  SHIPMENT {
    string tenant
    string awb
    string ndr_id
    string reason
    object data
    boolean open
  }
  CONVERSATION {
    string _id
    string token
    string status
    string mode
    string lang
    object ctx
    boolean rescued
  }
  MESSAGE {
    number _id
    string conv_id
    string author
    string text
  }
  WRITE {
    string _id
    string action
    string status
    boolean active
    number tries
  }
  EVENT {
    number _id
    string awb
    string type
    object detail
  }
```

| Collection | Holds | Important index |
|---|---|---|
| Shipment | One failed delivery, copied from the TMS | Unique `tenant + awb` |
| Conversation | One chat, its state and what the agent is waiting for | Unique `token`, the secret in the customer's link |
| Message | Every line of chat | `conv_id` |
| Event | The timeline shown in the console | `tenant + awb` |
| Write | Every change sent to the TMS. `_id` is the idempotency key | Unique live re-attempt per failed delivery |
| OptOut | Who said STOP | Unique `tenant + who` |
| BrandSetting | Tone, actions and languages edited in the console | Brand name as `_id` |

`tenant` is a hash of the TMS key. It keeps test runs that use another key apart from the pilot data, and the key itself is never stored.

## Reliability

**No double booking.** The TMS can save a change and lose the response. Three things protect against booking twice:

1. The ledger records the change before sending it. Every retry reuses the same idempotency key, which is built from the NDR, the action and the content.
2. The agent looks for an existing booking in the TMS before it books.
3. A unique MongoDB index refuses a second live re-attempt for the same failed delivery.

**Rate limit.** The client sends at most 28 requests a minute. Background work can use 18 of them, which keeps 10 free for live customers. It also honours `Retry-After`.

**TMS outage.** The customer is told the change is not confirmed yet. The write stays queued and is retried. After about 8 tries it goes to the desk, but opt-outs are retried for as long as it takes.

**Missed webhooks.** The webhook only triggers an early check. Polling is the source of truth.

## Safety

- Phones, names, pincodes and recognised addresses are masked before any Claude call. Logs hold no message text.
- Claude returns labels only and never writes to customers, so it cannot promise money.
- Desk replies that promise a refund, discount or free delivery are blocked.
- The welcome page is public and shows no customer data. The console needs a password when `OPS_PASSWORD` is set. Customer links use a secret token.

## Trade-offs

| Choice | Why | Cost |
|---|---|---|
| Rules first, Claude only if unclear | Fast, cheap, and works without the AI service | Rules need upkeep and miss new wording |
| Fixed replies | No invented promises | Less natural wording |
| Confirm before every write | A wrong booking wastes a courier trip | One extra message |
| Booked slots change only through the desk | The TMS documents no cancel call | More desk work |
| One server, locks in memory | Simple to run for a pilot | Needs shared locks and events before adding servers |
| Polling as the source of truth | The webhook drops events | New failures can take up to 5 minutes to appear |
| Web chat instead of WhatsApp | No approval wait during a pilot | Reply rates may differ on WhatsApp |
| Whole TMS record kept in `data` | A new TMS field needs no migration | Those fields are not checked by the schema |

## Before a wider rollout

- Connect the WhatsApp Business API in place of the web chat.
- Move locks and live updates to a shared store, so more than one server can run.
- Test the Claude reader with a real key and compare it with rules alone.
- Give each desk worker their own login in place of one shared password.
