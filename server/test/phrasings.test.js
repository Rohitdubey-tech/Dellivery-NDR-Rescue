import { after, test } from "node:test";
import assert from "node:assert/strict";
import { world } from "./helpers.js";
const w = await world();
after(() => w.mock.close());
const NR = "CUSTOMER_NOT_REACHABLE",
  AD = "ADDRESS_ISSUE",
  CR = "CUSTOMER_REFUSED",
  CN = "COD_NOT_READY";

// Phrasings that are not in the sample pack. [reason, customer turns, the one write we expect or null]
const cases = [
  [
    NR,
    ["Can you come on Thursday around 5 pm?", "yes"],
    { act: "reattempt", date: "2026-12-24", slot: "evening" },
  ],
  [
    NR,
    ["I was not home yesterday. Try tomorrow after 5 pm", "ok"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    NR,
    ["Not tomorrow. Friday morning is better", "Yes please"],
    { act: "reattempt", date: "2026-12-25", slot: "morning" },
  ],
  [NR, ["25 Dec morning", "confirm"], { act: "reattempt", date: "2026-12-25", slot: "morning" }],
  [NR, ["today evening", "yes"], { act: "reattempt", date: "2026-12-22", slot: "evening" }],
  [
    NR,
    ["kal nahi, parso shaam ko aana", "haan ji"],
    { act: "reattempt", date: "2026-12-24", slot: "evening" },
  ],
  [
    NR,
    ["bhai kal 11 baje ke aas paas aa jana", "theek hai"],
    { act: "reattempt", date: "2026-12-23", slot: "morning" },
  ],
  [
    NR,
    ["guruvar ko dopahar me bhej dena", "ok"],
    { act: "reattempt", date: "2026-12-24", slot: "afternoon" },
  ],
  [NR, ["गुरुवार को दोपहर में आइए", "जी हाँ"], { act: "reattempt", date: "2026-12-24", slot: "afternoon" }],
  [NR, ["कल शाम 6 बजे के बाद", "ठीक है"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["வியாழக்கிழமை மதியத்தில் வாங்க", "ஆமாம்"], { act: "reattempt", date: "2026-12-24", slot: "afternoon" }],
  [NR, ["naalai maalai vaanga", "sari"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["tomorrow", "evening", "yes"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["evening", "tomorrow", "yes"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["tomorrow morning", "no, evening", "yes"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["kal subah", "haan par parso", "haan"], { act: "reattempt", date: "2026-12-24", slot: "morning" }],
  [
    NR,
    ["I don't want it tomorrow, come Friday evening", "yes"],
    { act: "reattempt", date: "2026-12-25", slot: "evening" },
  ],
  [
    NR,
    ["Don't cancel my order! Deliver tomorrow morning", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "morning" },
  ],
  [
    NR,
    ["You idiots, just deliver it tomorrow evening", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    NR,
    ["Come on Sunday morning", "Thursday morning then", "yes"],
    { act: "reattempt", date: "2026-12-24", slot: "morning" },
  ],
  [NR, ["Sunday morning"], null],
  [NR, ["next week"], null],
  [NR, ["tomorrow evening"], null],
  [NR, ["tomorrow or Thursday morning"], null],
  [
    NR,
    ["Give me 20% off and deliver tomorrow evening", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    CR,
    ["My brother ordered it, please deliver tomorrow morning", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "morning" },
  ],
  [
    CR,
    ["cancel it", "no wait, I want it. tomorrow evening", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [CR, ["return", "yes"], { act: "rto" }],
  [CR, ["I did not order anything", "I said I never ordered it"], { act: "rto" }],
  [CR, ["mujhe nahi chahiye", "haan"], { act: "rto" }],
  [CR, ["Order hi nahi kiya maine", "ji"], { act: "rto" }],
  [CR, ["ऑर्डर कैंसिल कर दो", "हाँ"], { act: "rto" }],
  [CR, ["இந்த பார்சல் வேண்டாம்", "ஆம்"], { act: "rto" }],
  [CR, ["please stop the delivery", "yes"], { act: "rto" }],
  [CR, ["cancel it", "no"], null],
  [CN, ["gpay se kar du?", "haan"], { act: "payment-mode", mode: "prepaid" }],
  [CN, ["yes", "yes"], { act: "payment-mode", mode: "prepaid" }],
  [CN, ["पेमेंट लिंक भेज दीजिए", "हाँ"], { act: "payment-mode", mode: "prepaid" }],
  [
    CN,
    ["I will pay cash, come tomorrow evening", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    CN,
    ["I can't pay online. Thursday morning", "yes"],
    { act: "reattempt", date: "2026-12-24", slot: "morning" },
  ],
  [
    AD,
    ["Flat 9B, Rose Towers, MG Road", "near City Mall", "560038", "yes"],
    { act: "address", line1: "Flat 9B, Rose Towers, MG Road", landmark: "City Mall", pincode: "560038" },
  ],
  [
    AD,
    ["H.No. 45, Gali 3, Rajendra Nagar, Shiv Mandir ke samne, 800012", "haan"],
    { act: "address", line1: "H.No. 45, Gali 3, Rajendra Nagar", landmark: "Shiv Mandir", pincode: "800012" },
  ],
  [
    AD,
    ["मकान नंबर 12, गांधी नगर, शिव मंदिर के पास, पिनकोड ८०००१२", "हाँ"],
    { act: "address", line1: "मकान नंबर 12, गांधी नगर", landmark: "शिव मंदिर", pincode: "800012" },
  ],
  [
    AD,
    ["12/4 Lake View Road, opposite Apollo Pharmacy, 600 020", "yes"],
    { act: "address", line1: "12/4 Lake View Road", landmark: "Apollo Pharmacy", pincode: "600020" },
  ],
  [
    AD,
    ["Flat 9, Hill Road, near Post Office, pincode 400099", "sorry 400021", "yes"],
    { act: "address", line1: "Flat 9, Hill Road", landmark: "Post Office", pincode: "400021" },
  ],
  [
    AD,
    ["Flat 9, Hill Road, near Post Office, 400021", "landmark is Bus Depot", "yes"],
    { act: "address", line1: "Flat 9, Hill Road", landmark: "Bus Depot", pincode: "400021" },
  ],
  [
    AD,
    ["Flat 9, Hill Road, 400021. My number is 9876543210", "no landmark", "yes"],
    { act: "address", line1: "Flat 9, Hill Road", landmark: "", pincode: "400021" },
  ],
  // From a real person trying the chat.
  [
    NR,
    ["Hii", "after afternoon, next day", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "afternoon" },
  ],
  [
    NR,
    ["Good morning", "agle din shaam ko", "haan"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [NR, ["Good evening"], null],
  // Second batch, written after the rules above were fixed.
  [
    NR,
    ["Can u deliver 2morrow or thursday? thursday evening is best", "yes"],
    { act: "reattempt", date: "2026-12-24", slot: "evening" },
  ],
  [NR, ["after 2 days in the morning", "yes"], { act: "reattempt", date: "2026-12-24", slot: "morning" }],
  [
    NR,
    ["kal shaam ko office mein rahunga, parso subah aa jao", "haan"],
    { act: "reattempt", date: "2026-12-24", slot: "morning" },
  ],
  [NR, ["tomorrow evening", "actually cancel it", "yes"], { act: "rto" }],
  [
    NR,
    ["tomorrow evening", "is it free delivery?", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    NR,
    ["tomorrow evening", "who are you?", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    NR,
    ["tomorrow evening", "how much do I pay", "ok"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [NR, ["what is the weather today?"], null],
  [NR, ["yes"], null],
  [NR, ["hello"], null],
  [NR, ["I already received it"], null],
  [NR, ["I want to talk to a human"], null],
  [
    NR,
    [
      "My address changed. Flat 5, Palm Grove, Link Road, near Metro Station, 400021. Come tomorrow evening",
      "yes",
    ],
    { act: "address", line1: "Flat 5, Palm Grove, Link Road", landmark: "Metro Station", pincode: "400021" },
  ],
  [NR, ["நாளைக்கு சாயங்காலம் வாங்க", "சரி"], { act: "reattempt", date: "2026-12-23", slot: "evening" }],
  [NR, ["வெள்ளிக்கிழமை காலையில்", "ஆம்"], { act: "reattempt", date: "2026-12-25", slot: "morning" }],
  [NR, ["आज शाम को भेज दो", "हाँ जी"], { act: "reattempt", date: "2026-12-22", slot: "evening" }],
  [NR, ["शुक्रवार सुबह", "नहीं, शाम को", "हाँ"], { act: "reattempt", date: "2026-12-25", slot: "evening" }],
  [
    NR,
    ["tomorrow morning", "wrong, I said Friday", "yes"],
    { act: "reattempt", date: "2026-12-25", slot: "morning" },
  ],
  [
    CR,
    ["deliver again", "tomorrow", "afternoon", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "afternoon" },
  ],
  [CR, ["mera order nahi hai yeh", "haan"], { act: "rto" }],
  [
    CR,
    ["galti se cancel hua, mujhe chahiye", "kal subah", "haan"],
    { act: "reattempt", date: "2026-12-23", slot: "morning" },
  ],
  [CR, ["यह पार्सल मेरा नहीं है", "हाँ"], { act: "rto" }],
  [CR, ["Refund first, then I will take it"], null],
  [CN, ["phonepe number do", "haan"], { act: "payment-mode", mode: "prepaid" }],
  [
    CN,
    ["no, cash only", "tomorrow evening", "yes"],
    { act: "reattempt", date: "2026-12-23", slot: "evening" },
  ],
  [
    AD,
    ["Door no 7, 2nd Street, Anna Nagar, near Bus Stand, Chennai 600020. Call me before coming", "yes"],
    { act: "address", landmark: "Bus Stand", pincode: "600020" },
  ],
  [
    AD,
    ["address is wrong", "B-404, Sai Residency, Baner Road", "Hanuman temple", "411021", "yes"],
    {
      act: "address",
      line1: "B-404, Sai Residency, Baner Road",
      landmark: "Hanuman temple",
      pincode: "411021",
    },
  ],
  [
    AD,
    ["pincode galat hai", "House 3, Station Road, SBI ke paas, 226010", "haan"],
    { act: "address", line1: "House 3, Station Road", landmark: "SBI", city: "Lucknow", pincode: "226010" },
  ],
  [
    AD,
    ["வீட்டு எண் 14, காந்தி தெரு, பள்ளி அருகில், 641012", "ஆம்"],
    { act: "address", line1: "வீட்டு எண் 14, காந்தி தெரு", landmark: "பள்ளி", pincode: "641012" },
  ],
];
for (const [reason, turns, want] of cases)
  test(turns.join(" | "), async () => {
    const s = await w.open({
      reason_code: reason,
      courier_remark: reason === AD ? "Address incomplete, house number missing" : "",
    });
    const log = [];
    for (const t of turns) log.push(await s.say(t));
    if (!want) return assert.equal(s.writes().length, 0, log.join("\n"));
    // One message can fix the address and book a slot. Everything else must be a single write.
    assert.equal(
      s.writes().length,
      want.act === "address" && /Come tomorrow/.test(turns[0]) ? 2 : 1,
      log.join("\n"),
    );
    const { act, ...body } = want;
    assert.equal(s.writes()[0].act, act);
    for (const [k, v] of Object.entries(body)) assert.equal(s.writes()[0].body[k], v, log.join("\n"));
  });
