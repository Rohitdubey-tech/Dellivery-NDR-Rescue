import { hasHouseWord, looksLikeAddress, parseAddress } from "./address.js";
import { parseSchedule } from "./dates.js";
import { norm, wordCount, words } from "./text.js";

const HINGLISH = words(
  "hai|hain|nahi|nahin|nai|kal|parso|haan|han|haa|karo|kardo|kar|bhej|bhejo|mujhe|kya|sakta|sakti|sakte|ghar|paas|galat|tha|thi|theek|thik|wapas|vapas|lunga|lungi|loonga|bhaiya|bhai|aaj|kaun|kab|kyun|kyu|mein|mera|meri|mere|yeh|ye|aap|tum|ko|ke|ki|ka|se|jao|dena|de|dedo|lelo|chahiye|chaiye|subah|shaam|dopahar|sahi|accha|acha|batao|bolo|raha|rahi|paise|nakad|abhi|baad|toh|phir|pehle|mat|hoon|hun|maine|kiya|bilkul|karna|aana|aa|hoga|baje|wala|bekaar|pagal|somvar|mangalvar|budhvar|guruvar|shukravar|shanivar|itvaar",
  "giu",
);
const ENGLISH = words(
  "the|is|it|i|yes|you|your|my|please|want|this|that|can|will|not|don't|do|deliver|delivery|pay|online|tomorrow|today|morning|evening|afternoon|address|correct|wrong|order|ordered|never|come|send|cancel|what|who|how|when|are|was|and|give|works|house|near|sorry|have|cash|return|need|monday|tuesday|wednesday|thursday|friday|saturday|sunday",
  "giu",
);
const TANGLISH = words(
  "naalai|nalai|naalaikku|nalaikku|venum|vendum|vendam|venda|aama|aamaa|illai|illa|sari|panunga|pannunga|kaalai|maalai|madhiyam|mathiyam|anuppunga|vaanga|enna|naan|enakku|panam|mugavari|pakkathula|seri",
  "giu",
);

export function detectLang(raw) {
  const t = norm(raw);
  if (/\b(in|speak|talk|reply|write)\b.{0,12}\benglish\b|\benglish (please|only|me|mein)\b/i.test(t))
    return { lang: "en", locked: true };
  if (/\b(in|speak|talk|reply)\b.{0,12}\btamil\b|\btamil (please|la|only)\b|தமிழில்/iu.test(t))
    return { lang: "ta", locked: true };
  if (/\bhindi (me|mein|please|only)\b|\b(in|speak|talk|reply)\b.{0,12}\bhindi\b|हिंदी में|हिन्दी में/iu.test(t))
    return { lang: "hi", locked: true };
  if (/[\u0b80-\u0bff]/.test(t)) return { lang: "ta" };
  if (/[\u0900-\u097f]/.test(t)) return { lang: "hi" };
  const n = (r) => (t.match(r) ?? []).length;
  const h = n(HINGLISH),
    ta = n(TANGLISH),
    e = n(ENGLISH);
  if (ta && ta >= h) return { lang: "ta" };
  if (h && h >= e * 0.5) return { lang: "hinglish" };
  if (e >= 2 || (e === 1 && wordCount(t) >= 2)) return { lang: "en" };
  return {};
}

const STOP_ALONE =
  /^(?:(?:please|pls|plz|kindly|ok|just)\s+)*(?:stop|stop all|stop it|stop this|stop now|unsubscribe|opt\s?-?out|remove me|band karo|bandh karo|stop karo|stop kar do|बंद करो|बंद करें|बंद कीजिए|बन्द करो|स्टॉप|நிறுத்து|நிறுத்துங்கள்|நிறுத்தவும்|ஸ்டாப்)(?:\s+(?:please|pls|plz|now|sir|ji|immediately))*$/iu;
const STOP_MSG = [
  /\b(?:stop|don'?t|do not|no more|never|quit)\b.{0,18}\b(?:messag\w*|msgs?|text\w*|sms|whatsapp\w*|contact\w*|calling|call me|spamm?\w*|send\w* (?:me )?(?:anything|these|this))\b/iu,
  /\bstop (?:bhejna|sending)\b/iu,
  /\b(?:messages?|msgs?|sms|whatsapp)\b.{0,15}\b(?:mat|band|bandh|na)\b.{0,10}\b(?:kar\w*|bhej\w*|kijiye)\b/iu,
  /\b(?:mat|band)\b.{0,6}\b(?:message|msg|sms)\b/iu,
  /(?:मैसेज|मेसेज|संदेश|सन्देश).{0,15}(?:मत|बंद|बन्द|न भेज)/u,
  /(?:மெசேஜ|செய்தி|தகவல).{0,30}(?:அனுப்பாதீ|அனுப்பாதே|அனுப்ப வேண்டாம்|வேண்டாம்|நிறுத்து)/u,
  /(?:बंद|मत).{0,12}(?:मैसेज|मेसेज|संदेश)/u,
  /\b(?:remove|delete)\b.{0,8}\b(?:my|mera) (?:number|contact)\b|\bnumber (?:hata|delete|remove)\w*/iu,
  /\b(?:unsubscribe|opt me out|opt[ -]?out|take me off)\b/iu,
];
const NOT_STOP =
  /\b(?:don'?t|do not|mat)\s+stop\b|\bnever got (?:any )?(?:a )?(?:message|call|sms)|\bdid(?:n'?t| not)\b.{0,15}\b(?:message|call|contact)/iu;
export function isStop(raw) {
  const t = norm(raw);
  const bare = t
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (NOT_STOP.test(t)) return false;
  if (STOP_ALONE.test(bare)) return true;
  if (
    t
      .split(/[.,!;।\n]+/u)
      .some((s) => /^STOP$/.test(s.trim()) || /^(?:unsubscribe|please stop)$/iu.test(s.trim()))
  )
    return true;
  return STOP_MSG.some((r) => r.test(t));
}

const RX = {
  not_ordered:
    /\b(?:never|not|didn'?t|did not|haven'?t|have not)\b.{0,14}\border(?:ed)?\b|\bwho ordered\b|\bnot (?:my (?:order|parcel)|mine)\b|\bmer[ai] (?:order |parcel )?nahi+n?\b|मेरा (?:ऑर्डर |पार्सल )?(?:नहीं|नही)|என்னுடையது இல்லை|\b(?:order|mangwaya|mangaya|manga)\b.{0,12}\b(?:nahi|nahin|hi nahi)\b.{0,10}\b(?:kiya|kia|ki|mangwaya|mangaya|tha|hai)?|(?:ऑर्डर|आर्डर).{0,10}(?:नहीं|नही)|(?:नहीं|नही) (?:मंगवाया|मंगाया|मँगवाया)|ஆர்டர.{0,12}(?:செய்யவில்லை|செய்யவே|பண்ணல|பண்ணவில்லை|பண்ணவே|போடல|போடவில்லை|இல்லை)/iu,
  prepaid:
    /\b(?:upi|gpay|google pay|phonepe|paytm|online|prepaid|pre-paid|net ?banking|card)\b(?!.{0,8}\border)|\bpay(?:ment)? link\b|\blink (?:bhej|send|do)|\bsend.{0,12}\blink\b|ऑनलाइन|यूपीआई|जीपे|गूगल पे|फोनपे|पेटीएम|ஜிபே|போன்பே|பேடிஎம்|கார்டு|(?:भुगतान|पेमेंट).{0,8}लिंक|लिंक.{0,8}(?:भेज|दीजिए|दो)|ஆன்லைன|யுபிஐ|(?:கட்டண|பேமெண்ட்).{0,8}லிங்க|லிங்க.{0,8}அனுப்பு/iu,
  keep_cod:
    /\b(?:pay|give|have|arrange|keep|ready).{0,12}\bcash\b|\bcash (?:on delivery|ready|is ready|dunga|dungi|de dunga|rakh\w*|hi)\b|\b(?:cod|cash) (?:only|hi|pe|par)\b|कैश (?:दूंगा|दे दूंगा|तैयार)|नकद (?:दूंगा|दे|तैयार)|பணம் (?:தயார்|தருகிறேன்|ரெடி)/iu,
  discount:
    /\bdiscount\b|\d+\s*%|\bcoupon\b|\bcashback\b|\boffer (?:do|de|milega|hai)|\bkam (?:kar|karo|price|daam)|\b(?:reduce|lower|less).{0,10}\bprice\b|\bfree (?:delivery|shipping)\b|\bcheaper\b|\bsasta\b|\bsaste\b|छूट|डिस्काउंट|कम (?:कर|दाम|कीमत)|मुफ्त|தள்ளுபடி|டிஸ்கவுண்ட்|விலை.{0,8}குறை|இலவச/iu,
  refund:
    /\brefund\w*|\bmoney back\b|\bcompensat\w*|\bpaise? (?:wapas|vapas|vapis|wapis|return)|रिफंड|रिफ़ंड|पैसे? वापस|ரீஃபண்ட்|ரீபண்ட்|பணத்தை திரு|பணம் திரும்ப/iu,
  human:
    /\bwrong (?:number|person)\b|\bnumber (?:is )?(?:wrong|galat)\b|\bgalat number\b|\bnot that person\b|गलत नंबर|नंबर गलत|தவறான (?:எண்|நம்பர்)|ராங் நம்பர்|\b(?:complaint|complain|shikayat)\b|शिकायत|புகார்|\b(?:courier|delivery|driver|rider)\b.{0,30}\b(?:rude|misbehav\w*|shout\w*|abus\w*|threat\w*|badtameez\w*|asked (?:for )?(?:extra|money))\b|\b(?:human|agent|representative|real person|customer care|manager|supervisor|executive|call me|talk to (?:someone|a person|somebody)|speak to)\b|\b(?:kisi|insaan|aadmi).{0,12}\bbaat\b|\bbaat kar(?:na|ni|wa|ao)|किसी से बात|इंसान से|मैनेजर|கஸ்டமர் கேர்|மனிதர்|யாரிடமாவது பேச/iu,
  already_received:
    /\balready (?:got|received|delivered|have it)\b|\b(?:i )?(?:got|received) (?:it|the (?:parcel|package|order))\b|\bmil (?:gaya|chuka|gya)\b|मिल (?:गया|चुका)|கிடைத்து விட்டது|கிடைத்துவிட்டது|வந்துவிட்டது/iu,
  ask_who:
    /\bwho (?:is this|are you|r u)\b|\b(?:kaun|kon) (?:ho|hai|bol)|\baap kaun\b|\bwhich (?:company|brand)\b|\bis this (?:a )?(?:scam|spam|fraud|real)\b|आप कौन|कौन (?:हो|बोल|हैं)|நீங்கள் யார்|யார் நீங்க/iu,
  ask_item:
    /\b(?:what|which) (?:is (?:the |my |this )?|)(?:order|item|product|parcel|package)\b|\bwhat did i order\b|\b(?:kya|kaunsa|konsa|kaun sa)\b.{0,10}\b(?:order|saman|samaan|parcel|item)\b|\bkya mangwaya\b|(?:कौन सा|क्या).{0,8}(?:ऑर्डर|सामान|पार्सल)|என்ன (?:ஆர்டர்|பொருள்|பார்சல்)/iu,
  ask_amount:
    /\bhow much\b|\bwhat.{0,12}\b(?:amount|price|cost)\b|\b(?:kitna|kitne|kitni)\b.{0,14}\b(?:paisa|paise|dena|amount|rupa\w*|hai|ka)\b|कितना|कितने (?:का|पैसे|रुपए|रुपये)|எவ்வளவு/iu,
  ask_time:
    /\b(?:what|exact|which) time\b|\bwhen will (?:it|you|my|the)\b|\bkab (?:aa|tak|aayega|milega|deliver)|\bkitne baje\b|कब (?:आ|तक|मिल)|कितने बजे|எப்போது (?:வரும்|வரு|கிடை)|எத்தனை மணி/iu,
  thanks:
    /\b(?:thanks?|thank you|thx|dhanyavaad|dhanyawad|shukriya|great|perfect|nandri)\b|धन्यवाद|शुक्रिया|நன்றி/iu,
  no_landmark:
    /\bno (?:any )?landmark\b|\blandmark (?:nahi|nahin|none|na)\b|\bkoi landmark nahi|कोई लैंडमार्क नहीं|लैंडमार्क नहीं|லேண்ட்மார்க் இல்லை|அடையாளம் இல்லை/iu,
};
const REFUSE_STRONG =
  /\bcancel\w*|\breturn (?:it|this|the|my|kar|to|back|please|pls)|\bsend (?:it |this )?back\b|\btake (?:it|this) back\b|\b(?:stop|end) (?:the |this |my )?(?:delivery|order|shipment)\b|\breject\w*|\brto\b|\b(?:wapas|vapas|vapis|wapis|return)\b.{0,8}\b(?:le|lo|kar|kr|bhej|ley|le jao)|रद्द|कैंसिल|वापस (?:ले|कर|भेज|लो)|लौटा|ரத்து|கேன்சல்|திருப்பி|வாபஸ்/iu;
const REFUSE_WEAK =
  /\b(?:i |we |will |to )*(?:refuse|decline)\b|\b(?:bought|purchased|got|found)\b.{0,25}\b(?:shop|store|market|amazon|flipkart|elsewhere|locally)\b|\bnot (?:taking|accepting|buying)\b|\bwon'?t (?:take|accept|buy)\b|\btoo (?:expensive|costly|high|late)\b|\bchanged my mind\b|\bmeh?e?nga\b|\bman nahi\b|महंगा|மனசு மாறி|\bby mistake\b|\bgalti se\b|गलती से|தவறுதலாக|\b(?:don'?t|do not|dont|no longer|not) (?:really )?(?:want|need|interested|required?)\b|\bnot interested\b|\bnahi+n? (?:chahiye|chaiye|lena|leni|lunga|lungi|mangta)\b|\bmat (?:bhejo|bhejna|lao)\b|\bdon'?t (?:deliver|bring|send it)\b|\b(?:vendaam|vendam|venda)\b|\b(?:bought|got) (?:it |one )?(?:elsewhere|from (?:somewhere|another))|नहीं (?:चाहिए|लेना|लूंगा|चाहिये)|नही चाहिए|मत (?:भेज|लाओ)|வேண்டாம்|வேணாம்/iu;
const REFUSE_NEG =
  /\b(?:don'?t|do not|dont|not|never|didn'?t|did not)\s+(?:want to |wanna |please )?(?:cancel|return|reject|refuse|send (?:it )?back)\w*|\b(?:cancel|return|wapas|vapas|reject)\w*\s+(?:mat|nahi|nahin|na)\b(?: kar\w*)?|(?:रद्द|कैंसिल|वापस)\s*(?:मत|नहीं)|(?:ரத்து|கேன்சல்|திருப்பி)\s*(?:செய்ய|பண்ண|அனுப்ப)?\s*(?:வேண்டாம்|வேணாம்|ாதீர்கள்)/iu;
const WANTS =
  /\b(?:i |yes |still |do )*(?:want|need) (?:it|this|the|my|delivery)\b|\bdeliver (?:it|again|the|my)\b|\bplease (?:deliver|come|send)\b|\bsend it (?:again|please)\b|\b(?:haan|han|ha|mujhe)?\s*chahiye\b|\bbhej (?:do|dena|dijiye)\b|\baa ja\w*|\bdobara\b|\breschedul\w*|\btry again\b|\b(?:venum|vendum)\b|चाहिए|चाहिये|भेज (?:दो|दीजिए|दें)|दोबारा|வேண்டும்|வேணும்|அனுப்புங்கள்|வாருங்கள்|வாங்க/iu;
const ABUSE =
  /\b(?:idiots?|stupid|useless|morons?|fools?|dumb|bastards?|assholes?|shit\w*|fuck\w*|f\*+k?|bitch\w*|bloody|hell|scamm?ers?|cheat(?:s|ers?|ing)?|liars?|frauds?|worst|pathetic|bakwas|bakwaas|bekaa?r|pagal|paagal|gadh[ae]|ullu|kutt[ae]|kamin[ae]|haram\w*|saal[ae]|chuti?y\w*|bhos\w*|madarch\w*|bhench\w*|behench\w*|mc|bc|chor|nikamm[ae]|dima+g (?:mat|kharab)|loosu|muttal|naaye?|shut up|get lost|wasting my time)\b|\bbaar baar (?:message|msg|call|phone)|\bpareshan (?:mat|kar)|बेकार|पागल|मूर्ख|परेशान (?:मत|कर)|बेवकूफ|गधे|कुत्ते|कमीने|हराम|साले|चोर|निकम्मे|बकवास|दिमाग (?:मत|खराब)|பயனற்ற|முட்டாள்|தொல்லை|நாயே|லூசு|திருட|கேவலம்|மோசமான/iu;
const MASKED_ABUSE = /(?:^|\s)(?:f|s|b|a)[*@#$]{2,}/iu;
const ADDRESS_OK =
  /\b(?:address|adress|location)\b(?: (?:is|hai|to|bilkul|only|already))* (?:correct|right|fine|same|ok|sahi|theek|thik)\b|\b(?:correct|right|same|sahi) (?:address|adress)\b(?! (?:is|hai))|पता (?:तो |बिल्कुल )?(?:सही|ठीक)|முகவரி சரி/iu;
const OFF_TOPIC =
  /\b(?:cricket|match|score|ipl|football|weather|mausam|movie|film|song|joke|recipe|news|election|politics|horoscope|girlfriend|homework|bitcoin|stock market|poem|capital of|president|prime minister|recommend|suggest)\b|\b(?:accha|acha|good|best|naya|new|konsa|kaunsa) (?:phone|mobile|laptop|restaurant|shoes?)\b|मैच|क्रिकेट|मौसम|फिल्म|फ़िल्म|गाना|चुटकुला|(?:अच्छा|नया) (?:फोन|मोबाइल)|மேட்ச்|கிரிக்கெட்|வானிலை|படம்|பாட்டு|(?:நல்ல|புதிய) (?:போன்|மொபைல்)/iu;
const YES = words(
  "yes|yeah|yep|yup|ya|yess|y|ok|okay|okey|sure|correct|right|confirm|confirmed|fine|perfect|absolutely|haan|han|haa|ha|hanji|haanji|ji|sahi|theek|thik|bilkul|done|pakka|kar do|kardo|aama|aamaa|aam|sari|seri|हाँ|हां|हा|जी|सही|ठीक|बिल्कुल|कर दो|कर दीजिए|ओके|பண்ணுங்க|ஆம்|ஆமாம்|ஆமா|சரி|ஓகே",
);
const NO = words(
  "no|nope|nah|not|wrong|incorrect|nahi|nahin|nai|galat|mat|isn't|don't|नहीं|नही|गलत|ना|मत|இல்லை|இல்ல|தவறு|வேண்டாம்|illai|illa",
);
const NO_PROBLEM = /\bno (?:problem|issues?|worries)\b|\bkoi (?:baat|dikkat) nahi/iu;
const WRONG_ADDRESS =
  /\b(?:address|adress|pin ?code|location|house (?:no|number))\b.{0,20}\b(?:wrong|incorrect|galat|missing|incomplete|changed?|update|badal|different|not correct)\b|\b(?:wrong|incorrect|galat|change|update|new|naya|correct)\b.{0,14}\b(?:address|adress|pin ?code|location)\b|\b(?:shifted|moved (?:to|house))\b|(?:पता|पिनकोड).{0,8}(?:गलत|बदल|अधूरा|नया)|(?:गलत|नया) पता|முகவரி.{0,10}(?:தவறு|மாற்ற|மாறி)|புதிய முகவரி/iu;

export function understand(raw, now, opts = {}) {
  const text = norm(raw);
  const GREET =
    /^\W*(?:h+i+|he+y+|hell?o+|helo|hlo|namaste|namaskar|vanakkam|good (?:morning|afternoon|evening)|नमस्ते|नमस्कार|हेलो|हैलो|வணக்கம்|ஹலோ)(?![\p{L}\p{M}])/iu;
  const t0 = opts.brand
    ? text.replace(new RegExp(opts.brand.replace(/[^\p{L}\p{N} ]/gu, "."), "giu"), " ")
    : text;
  // "Good morning" is a greeting, not a delivery slot.
  const t = t0.replace(/\bgood (?:morning|afternoon|evening|night)\b/giu, " ");
  const intents = new Set();
  const { lang, locked } = detectLang(text);
  const schedule = parseSchedule(t, now);
  const u = (clear, address = {}) => ({
    intents,
    schedule,
    address,
    lang,
    langLocked: locked,
    clear,
    source: "rules",
  });
  if (isStop(t)) {
    intents.add("stop");
    return u(true);
  }

  for (const [k, r] of Object.entries(RX)) if (r.test(t)) intents.add(k);
  if (/\bpaid online\b|\balready paid\b|\bpay kar diya\b/iu.test(t)) {
    intents.delete("prepaid");
    intents.add("human");
  }
  if (
    /\b(?:can'?t|cannot|don'?t|do not|won'?t|not)\b.{0,12}\b(?:pay online|online|upi)\b|\bonline (?:nahi|nahin|mat)\b|ऑनलाइन नहीं|ஆன்லைன.{0,8}(?:வேண்டாம்|முடியாது)/iu.test(
      t,
    )
  ) {
    intents.delete("prepaid");
    intents.add("keep_cod");
  }
  const bare = t.replace(/[^\p{L}\p{M}\s]/gu, "").trim();
  const neg = REFUSE_NEG.test(t);
  const strong =
      !neg && (REFUSE_STRONG.test(t) || /^(?:return|returned|wapas|vapas|वापस|வாபஸ்)$/iu.test(bare)),
    weak = !neg && REFUSE_WEAK.test(t);
  const moneyBack = intents.has("refund") && !/\bcancel|\breturn (?:it|this)|रद्द|ரத்து/iu.test(t);
  // "I don't want it tomorrow, come Monday" is a reschedule. "Cancel it" never is.
  if (
    (strong && !moneyBack) ||
    (weak && !schedule.date && !schedule.problem && !intents.has("discount") && !moneyBack)
  )
    intents.add("refuse");
  if (
    neg ||
    ((WANTS.test(t) || /^(?:re)?deliver(?:y|ed)?(?: again)?$/iu.test(bare)) &&
      !weak &&
      !strong &&
      !intents.has("not_ordered") &&
      !intents.has("discount") &&
      !intents.has("refund"))
  )
    intents.add("wants_delivery");
  if (/\bnever ordered\b.{0,20}\bfrom you before\b/iu.test(t)) intents.delete("not_ordered");

  const addressy = looksLikeAddress(t) || Boolean(opts.expectingAddress);
  const noise = (s) => {
    const p = parseSchedule(s, now);
    return (
      (p.mentioned && !hasHouseWord(s)) ||
      /^\s*(?:yes|no|ok|okay|haan|nahi|sorry|hi|hello|hey|thanks|thank you|हाँ|नहीं|ஆம்|மன்னிக்கவும்|माफ कीजिए)?[\s,]*$/iu.test(
        s,
      ) ||
      ((OFF_TOPIC.test(s) || ABUSE.test(s)) && !/\d/.test(s))
    );
  };
  let address = {};
  if (addressy) {
    address = parseAddress(t, { expecting: opts.expectingAddress, isNoise: noise });
    if (
      !hasHouseWord(t) &&
      !opts.expectingAddress &&
      !WRONG_ADDRESS.test(t) &&
      !address.pincode &&
      !address.badPincode
    )
      address = {};
  } else if (/\b(?:near|landmark|opposite)\b|ke paas|के पास|அருகில்/iu.test(t) && !schedule.mentioned) {
    address = parseAddress(t, { isNoise: noise });
  }
  if (intents.has("no_landmark")) address = { pincode: address.pincode, badPincode: address.badPincode };
  if (address.line1 || address.landmark || address.pincode || address.badPincode || WRONG_ADDRESS.test(t))
    intents.add("address");
  // While an address waits for a yes, "400013" on its own is a correction.
  if (opts.pendingAddress && !address.pincode && /^\D{0,20}[1-9]\d{5}\D{0,12}$/u.test(t)) {
    address = { pincode: t.match(/\d{6}/)[0] };
    intents.add("address");
  }
  if (
    ADDRESS_OK.test(t) &&
    !/\b(?:not|nahi|galat|wrong)\b|नहीं|गलत|இல்லை/iu.test(t) &&
    !address.pincode &&
    !address.badPincode &&
    !/\d/.test(address.line1 ?? "")
  ) {
    address = {};
    intents.delete("address");
    intents.add("wants_delivery");
  }
  if (intents.has("address")) {
    intents.delete("not_ordered");
    intents.delete("ask_time");
  }

  // "Call me before you come" is a note for the courier, not a request for a person.
  if (/\bcall me\b|\b(?:rude|misbehav)/iu.test(t) && (schedule.mentioned || intents.has("address")))
    intents.delete("human");

  if (GREET.test(text) && wordCount(text) <= 4 && !intents.size && !schedule.mentioned) intents.add("greet");
  const yes = YES.test(t),
    no = NO.test(t) && !NO_PROBLEM.test(t);
  if (no) intents.add("no");
  else if (yes || /👍|✅|👌/u.test(t) || NO_PROBLEM.test(t)) intents.add("yes");
  const actionable =
    [
      "refuse",
      "not_ordered",
      "wants_delivery",
      "prepaid",
      "address",
      "keep_cod",
      "human",
      "already_received",
    ].some((i) => intents.has(i)) || schedule.mentioned;
  if (ABUSE.test(t) || MASKED_ABUSE.test(t)) {
    if (!actionable) intents.add("abuse");
  }
  if (OFF_TOPIC.test(t) && !actionable && !intents.has("discount") && !intents.has("refund"))
    intents.add("off_topic");
  const count =
    [...intents].filter((i) => !["yes", "no", "thanks"].includes(i)).length + (schedule.mentioned ? 1 : 0);
  const n = wordCount(t);
  // Clear means a short, single-purpose message. Anything longer or mixed gets a second reading.
  const clear =
    (intents.has("address") &&
      Boolean(address.line1 || address.pincode || address.badPincode || opts.expectingAddress)) ||
    (count >= 1 && count <= 2 && n <= 14) ||
    (count === 0 && (yes || no || intents.has("thanks")) && n <= 5);
  return u(clear, address);
}
