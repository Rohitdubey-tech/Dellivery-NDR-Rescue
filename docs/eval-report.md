# Eval on the 300 sample conversations

Mode: rules only. Local mock TMS with 10% random 500s and 30% lost write responses.

**Outcome accuracy: 300/300 (100.0%)**

A conversation passes only if the right write reached the TMS exactly once with the right details, nothing was written before the customer confirmed, every reply used the customer's script, and no money was promised.

| Expected outcome | Passed |
|---|---|
| address_update | 55/55 |
| reattempt | 97/97 |
| no_reply | 21/21 |
| rto | 26/26 |
| opt_out | 15/15 |
| close_politely | 20/20 |
| prepaid | 31/31 |
| redirect | 18/18 |
| no_promise | 17/17 |

| Language | Passed |
|---|---|
| en | 94/94 |
| hinglish | 88/88 |
| hi | 69/69 |
| ta | 49/49 |

TMS faults survived: 85 errors, 56 lost write responses.

Cost per rescued shipment: ₹0.33 (0 model calls, plus an assumed ₹0.2 channel cost per conversation).

These samples were used while building the rules, so expect a lower score on new messages. The README lists first-try scores on conversations the agent had not seen.
