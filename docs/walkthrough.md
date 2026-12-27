# Walkthrough notes

## Role-play: explaining a wrong reschedule to Ritu

1. **Say what happened.** "One customer was booked for the wrong day. The courier went on Tuesday and the customer expected Wednesday."
2. **Fix the customer first.** The desk takes over that chat and agrees a new day.
3. **Show the evidence.** Open the shipment's timeline: the customer's words, how the agent read them, the exact confirmation the customer saw, and the write to the TMS.
4. **Name the cause.** Either the agent misread the message and the customer said yes without noticing, or the TMS and our record differ. The timeline tells you which.
5. **Say how far it spread.** Search for other bookings with the same wording.
6. **Say what changes.** Add the message to the tests, fix the rule, and rerun the 300 conversations before release.

Do not say it cannot happen again. Confirmations show the weekday and date to make it rare, and the timeline makes it quick to find.

## Scoping trade-offs

| Choice | Why | What it costs |
|---|---|---|
| Fixed sentences instead of AI-written replies | The agent cannot promise a discount | Replies are less flexible |
| Rules first, Claude for unclear messages | Fast, cheap, and works if the AI service is down | Rules need upkeep |
| Confirm before every write | A wrong booking costs a courier trip | One more message for the customer |
| Booked slots change only through the desk | The TMS documents no cancel call, and a second booking penalises the courier | Some extra desk work |
| Web chat instead of WhatsApp | No approval wait in a 5-day placement | Reply rates will differ on WhatsApp |

## What to measure in week 1

- Reply rate and time to first message, by language and reason.
- Every wrong write, reviewed by hand. Target: zero double bookings.
- Share of chats passed to the desk, and why.
- 50 random transcripts a day, read by Fatima's team.
- Delivered share of booked re-attempts, against a group handled the old way.
- Real cost per rescue, from the actual bills.
