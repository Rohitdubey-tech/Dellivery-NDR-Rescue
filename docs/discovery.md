# Discovery note: NDR rescue pilot

**Client:** Dellivery, last-mile operations. **Sponsor:** Ritu Malhotra. **Placement:** 5 days, then a 4-week pilot.

## The problem

About 18% of cash-on-delivery shipments fail on the first attempt. The desk reaches about 35% of those customers, usually after the parcel is already marked for return. Each return costs the brand ₹150 to ₹200, and brands are leaving over it.

## Users

| User | What they need |
|---|---|
| Customer | Fix the delivery in a minute, in their own language, without a call |
| NDR desk (40 people, led by Fatima) | See every conversation, step in, and not repeat work the agent did |
| Ops head (Ritu) | How many were rescued, how fast, and at what cost |
| TMS engineer (Karan) | No overload and no duplicate writes |
| Courier | The right slot and address on the next run, once |
| Brand | Fewer returns, and no promises made in its name |

## Today's process

1. A delivery fails and the TMS records an NDR with a reason.
2. The desk works through a spreadsheet and calls customers by hand.
3. Most calls are missed. The parcel is often on its way back before anyone gets through.
4. Changes are typed into the TMS. A past vendor retry put one shipment in a courier's run twice.

## What the data says (2,000 sandbox NDRs)

| Reason | Share | What fixes it |
|---|---|---|
| Not reachable | 38% | New slot |
| Address issue | 23% | Corrected address with a pincode check |
| Asked for later | 14% | New slot |
| Refused or "not ordered" | 13% | Ask once, then return without arguing |
| Cash not ready | 12% | Online payment, or a new slot |

About 87% of failures have a reason that a message could fix. That is a ceiling, not a forecast. Preferred language is missing for 31% of customers, so the agent guesses from the city and then follows the customer's own language.

## Success metrics

| Metric | Today | Week 4 target | Source |
|---|---|---|---|
| RTO rate on pilot brands | 31% | Below 24% | TMS final status |
| Re-attempt success | Not given | Above 70% | TMS, delivered ÷ re-attempts booked |
| Median time to resolve | Not given | Under 2 hours | Our timeline |
| Customers contacted within 30 minutes | About 35% ever reached | Every customer | Our timeline |
| Cost per rescued shipment | Not measured | Under ₹10 | Model and channel bills |
| Double bookings, messages after STOP, promises of money | At least one known case of two of these | Zero | Audit of writes and messages |

The console's "rescued" figure counts fixes saved in the TMS. It is an early signal. Only a delivered parcel proves a rescue, so RTO rate decides whether the pilot worked. We should hold back some shipments on the old process to compare against.

## In scope

- Polling the TMS every 5 minutes. The webhook is treated only as a hint because it drops events.
- Chat in English, Hindi, Hinglish and Tamil for all five reasons.
- Write-back of slot, address, online payment, return and opt-out, each after the customer confirms. STOP takes effect at once.
- One reminder, then the desk, plus one automatic call. Human takeover at any time.
- Settings per brand: tone, allowed actions, languages.

## Out of scope for the pilot

- Live WhatsApp Business traffic. It needs a verified sender and approved templates, so the pilot uses a web chat with the same flow.
- Changing a re-attempt that is already booked. The TMS documents no cancel call, so the desk handles it.
- Refunds, discounts, order changes and exact arrival times.
- Phone calls over a telecom line. The voice call runs in the browser.

## Risks

| Risk | What we do |
|---|---|
| A write succeeds but its response is lost | Same idempotency key on every retry, a write ledger, and a check of the TMS before booking |
| The agent misreads a message | Nothing except STOP is written until the customer confirms the exact day, slot or address |
| Personal data reaches an AI provider | Phones, names, pincodes and recognised addresses are masked first. Unusual address formats could slip through, so legal should review samples in week 1 |
| Someone promises money | The agent can only send approved sentences. Desk replies that promise money are blocked |
| The TMS limit of 30 requests a minute | Slots are reserved for live chats. At higher volume we need a higher limit |
| Family members share one phone | An opt-out applies to the phone number, across all its shipments |

## Questions for Dellivery

1. Can a booked re-attempt be changed or cancelled through the API?
2. Which hours may we message customers?
3. How long may we keep chat transcripts?
4. Which two or three brands go first?
