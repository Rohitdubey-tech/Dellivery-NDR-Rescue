# Code tour

A guide to the code for someone who knows MERN. Read the files in this order.

## What happens when a customer writes "kal shaam ko aana"

| Step | File | What it does |
|---|---|---|
| 1 | `client/src/chat/Chat.jsx` | `send()` posts the text to `/api/chat/:token/messages` |
| 2 | `server/src/routes/chat.js` | Finds the conversation by its secret token and calls `receive()` |
| 3 | `server/src/agent/orchestrator.js` | `receive()` saves the message and handles STOP first |
| 4 | `server/src/agent/nlu.js` | `understand()` finds the intent, language, day, slot and address |
| 5 | `server/src/agent/llm.js` | Only if step 4 is unsure and a key is set: asks Claude, with personal data masked |
| 6 | `server/src/agent/orchestrator.js` | `decide()` makes a plan and asks "Is this correct?" |
| 7 | `server/src/agent/replies.js` | Provides the sentence in the customer's language |

When the customer then says "haan":

| Step | File | What it does |
|---|---|---|
| 8 | `server/src/agent/orchestrator.js` | `execute()` runs the plan |
| 9 | `server/src/writeback.js` | `writeBack()` records the change in MongoDB, then sends it |
| 10 | `server/src/tms/client.js` | `request()` waits for a free slot, sends, and retries with the same key |
| 11 | `server/src/store.js` | `save()` tells open screens to refresh |
| 12 | `client/src/lib/useLive.js` | The console and chat reload what changed |

## The MongoDB collections

| Model | One document is |
|---|---|
| `Shipment` | A failed delivery, copied from the TMS |
| `Conversation` | A chat, with what the agent is waiting for in `ctx` |
| `Message` | A chat message |
| `Event` | A line in the timeline |
| `Write` | A change sent to the TMS. Its `_id` is the idempotency key |
| `OptOut` | Someone who said STOP |
| `BrandSetting` | Settings changed in the console |

## Questions you may be asked

**How do you stop double bookings?** Four ways:

1. `withLock` handles one message at a time for each shipment.
2. The idempotency key is built from the failed delivery and the change, so a retry always has the same key and the TMS ignores repeats.
3. A unique index on `Write` refuses a second live booking.
4. The agent checks the TMS for an existing booking before it writes.

**Why record a write before sending it?** If the server stops halfway, the record is still there. The scheduler finds it and retries with the same key.

**What if the TMS is down?** The customer is told the change is not confirmed yet. `drainWrites()` keeps trying. After 8 tries it goes to the desk.

**Why doesn't Claude write the replies?** Someone once offered a customer 10% off and the brand sent the bill. Fixed sentences cannot do that.

**How do live updates work?** Server-sent events. The browser keeps one connection open, and the server sends the id of each conversation that changes.

**Why did the opt-out rule differ for tests?** Every shipment made with `/v1/sandbox/ndr` has the same phone number. Blocking by phone would silence every later test.
