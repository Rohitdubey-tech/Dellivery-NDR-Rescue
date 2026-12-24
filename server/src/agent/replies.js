import { dayDiff, weekday } from "./dates.js";

/** Every sentence the agent can say. Nothing here is model-written, so nothing here can promise money. */
export const R = {
  hello: {
    en: "Hi {name}, this is Dellivery about your {brand} order ({item}, ₹{amount}).",
    hinglish: "Hi {name}, Dellivery se message hai, aapke {brand} order ({item}, ₹{amount}) ke baare mein.",
    hi: "नमस्ते {name}, Dellivery से संदेश है, आपके {brand} ऑर्डर ({item}, ₹{amount}) के बारे में।",
    ta: "வணக்கம் {name}, உங்கள் {brand} ஆர்டர் ({item}, ₹{amount}) பற்றி Dellivery-லிருந்து பேசுகிறோம்.",
  },
  hello_formal: {
    en: "Dear {full_name}, this is Dellivery regarding your {brand} order ({item}, ₹{amount}).",
    hinglish:
      "Namaste {full_name} ji, Dellivery se sampark kar rahe hain, aapke {brand} order ({item}, ₹{amount}) ke baare mein.",
    hi: "नमस्ते {full_name} जी, Dellivery आपसे आपके {brand} ऑर्डर ({item}, ₹{amount}) के बारे में संपर्क कर रहा है।",
    ta: "மதிப்பிற்குரிய {full_name}, உங்கள் {brand} ஆர்டர் ({item}, ₹{amount}) தொடர்பாக Dellivery தொடர்பு கொள்கிறது.",
  },
  open_CUSTOMER_NOT_REACHABLE: {
    en: "We came to deliver it but could not reach you. Which day and time suits you: morning, afternoon or evening?",
    hinglish:
      "Hum delivery ke liye aaye the par aapse baat nahi ho payi. Kaunsa din aur time theek rahega: subah, dopahar ya shaam?",
    hi: "हम डिलीवरी के लिए आए थे, पर आपसे संपर्क नहीं हो पाया। कौन सा दिन और समय ठीक रहेगा: सुबह, दोपहर या शाम?",
    ta: "டெலிவரிக்கு வந்தோம், ஆனால் உங்களைத் தொடர்பு கொள்ள முடியவில்லை. எந்த நாள், எந்த நேரம் வசதி: காலை, மதியம் அல்லது மாலை?",
  },
  open_ADDRESS_ISSUE: {
    en: "We could not find your address. Please send your house number and street, a nearby landmark, and the 6-digit pincode.",
    hinglish:
      "Humein aapka address nahi mila. Please apna house number aur street, paas ka landmark aur 6 digit ka pincode bhejiye.",
    hi: "हमें आपका पता नहीं मिला। कृपया मकान नंबर और गली, पास का लैंडमार्क और 6 अंकों का पिनकोड भेजिए।",
    ta: "உங்கள் முகவரியைக் கண்டுபிடிக்க முடியவில்லை. வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம் மற்றும் 6 இலக்க பின்கோடு அனுப்புங்கள்.",
  },
  open_FUTURE_DELIVERY_REQUESTED: {
    en: "You asked us to come later. Which day and time suits you: morning, afternoon or evening?",
    hinglish: "Aapne baad mein aane ko kaha tha. Kaunsa din aur time theek rahega: subah, dopahar ya shaam?",
    hi: "आपने बाद में आने को कहा था। कौन सा दिन और समय ठीक रहेगा: सुबह, दोपहर या शाम?",
    ta: "பிறகு வரச் சொன்னீர்கள். எந்த நாள், எந்த நேரம் வசதி: காலை, மதியம் அல்லது மாலை?",
  },
  open_CUSTOMER_REFUSED: {
    en: "Our courier noted that the parcel was not accepted. Would you like it delivered again, or should we return it?",
    hinglish:
      "Courier ne note kiya ki parcel accept nahi hua. Aapko dobara delivery chahiye, ya hum ise return kar dein?",
    hi: "कूरियर ने बताया कि पार्सल स्वीकार नहीं हुआ। क्या आप दोबारा डिलीवरी चाहते हैं, या हम इसे वापस भेज दें?",
    ta: "பார்சல் ஏற்கப்படவில்லை என்று கூரியர் குறிப்பிட்டார். மீண்டும் டெலிவரி வேண்டுமா, அல்லது திருப்பி அனுப்பவா?",
  },
  open_COD_NOT_READY: {
    en: "Cash was not ready at delivery. Would you like to pay online instead, or choose a new day and pay cash then?",
    hinglish:
      "Delivery ke time cash ready nahi tha. Aap online pay karna chahenge, ya naya din chunkar cash denge?",
    hi: "डिलीवरी के समय नकद तैयार नहीं था। क्या आप ऑनलाइन भुगतान करना चाहेंगे, या नया दिन चुनकर नकद देंगे?",
    ta: "டெலிவரியின்போது பணம் தயாராக இல்லை. ஆன்லைனில் செலுத்த விரும்புகிறீர்களா, அல்லது வேறு நாளில் பணமாகத் தருவீர்களா?",
  },
  open_SLOT_ONLY: {
    en: "Cash was not ready at delivery. Which day and time should we come again: morning, afternoon or evening?",
    hinglish:
      "Delivery ke time cash ready nahi tha. Hum dobara kis din aur time aayein: subah, dopahar ya shaam?",
    hi: "डिलीवरी के समय नकद तैयार नहीं था। हम दोबारा किस दिन और समय आएँ: सुबह, दोपहर या शाम?",
    ta: "டெலிவரியின்போது பணம் தயாராக இல்லை. மீண்டும் எந்த நாள், எந்த நேரம் வரலாம்: காலை, மதியம் அல்லது மாலை?",
  },
  stop_hint: {
    en: "Reply STOP to opt out.",
    hinglish: "Messages band karne ke liye STOP likhein.",
    hi: "संदेश बंद करने के लिए STOP लिखें।",
    ta: "செய்திகளை நிறுத்த STOP என அனுப்புங்கள்.",
  },
  ask_schedule: {
    en: "Which day and time should we come? You can choose from {dates}, in the morning, afternoon or evening.",
    hinglish: "Hum kis din aur time aayein? Aap {dates} mein se chun sakte hain: subah, dopahar ya shaam.",
    hi: "हम किस दिन और समय आएँ? आप {dates} में से चुन सकते हैं: सुबह, दोपहर या शाम।",
    ta: "எந்த நாள், எந்த நேரம் வரலாம்? {dates} ஆகியவற்றில் ஒன்றைத் தேர்வு செய்யுங்கள்: காலை, மதியம் அல்லது மாலை.",
  },
  ask_slot: {
    en: "{day} works. What time suits you: morning, afternoon or evening?",
    hinglish: "{day} theek hai. Kaunsa time sahi rahega: subah, dopahar ya shaam?",
    hi: "{day} ठीक है। कौन सा समय सही रहेगा: सुबह, दोपहर या शाम?",
    ta: "{day} சரி. எந்த நேரம் வசதி: காலை, மதியம் அல்லது மாலை?",
  },
  ask_day: {
    en: "Sure, {slot}. Which day should we come? You can choose from {dates}.",
    hinglish: "Theek hai, {slot}. Kis din aayein? Aap {dates} mein se chun sakte hain.",
    hi: "ठीक है, {slot}। किस दिन आएँ? आप {dates} में से चुन सकते हैं।",
    ta: "சரி, {slot}. எந்த நாள் வரலாம்? {dates} ஆகியவற்றில் ஒன்றைத் தேர்வு செய்யுங்கள்.",
  },
  bad_sunday: {
    en: "We do not deliver on Sundays.",
    hinglish: "Sunday ko delivery nahi hoti.",
    hi: "रविवार को डिलीवरी नहीं होती।",
    ta: "ஞாயிற்றுக்கிழமை டெலிவரி இல்லை.",
  },
  bad_too_far: {
    en: "We can only book up to 3 days ahead.",
    hinglish: "Hum sirf agle 3 din tak ki booking kar sakte hain.",
    hi: "हम केवल अगले 3 दिन तक की बुकिंग कर सकते हैं।",
    ta: "அடுத்த 3 நாட்களுக்குள் மட்டுமே பதிவு செய்ய முடியும்.",
  },
  bad_past: {
    en: "That day has already passed.",
    hinglish: "Woh din nikal chuka hai.",
    hi: "वह दिन निकल चुका है।",
    ta: "அந்த நாள் முடிந்துவிட்டது.",
  },
  bad_slot_passed: {
    en: "That time has already passed today.",
    hinglish: "Aaj woh time nikal chuka hai.",
    hi: "आज वह समय निकल चुका है।",
    ta: "இன்று அந்த நேரம் முடிந்துவிட்டது.",
  },
  confirm_reattempt: {
    en: "We will deliver {day}, in the {slot}.",
    hinglish: "Hum {day}, {slot} ko deliver karenge.",
    hi: "हम {day}, {slot} को डिलीवर करेंगे।",
    ta: "{day}, {slot} டெலிவரி செய்வோம்.",
  },
  confirm_address: {
    en: "Your address will be updated to: {address}.",
    hinglish: "Aapka address yeh ho jayega: {address}.",
    hi: "आपका पता यह हो जाएगा: {address}।",
    ta: "உங்கள் முகவரி இவ்வாறு மாற்றப்படும்: {address}.",
  },
  confirm_prepaid: {
    en: "We will switch this order from cash to online payment, and you will get a payment link for ₹{amount}.",
    hinglish:
      "Hum is order ko cash se online payment par badal denge, aur aapko ₹{amount} ka payment link milega.",
    hi: "हम इस ऑर्डर को नकद से ऑनलाइन भुगतान में बदल देंगे, और आपको ₹{amount} का भुगतान लिंक मिलेगा।",
    ta: "இந்த ஆர்டரை பணத்திலிருந்து ஆன்லைன் கட்டணத்திற்கு மாற்றுவோம், ₹{amount} கட்டண லிங்க் உங்களுக்கு வரும்.",
  },
  confirm_rto: {
    en: "We will cancel this delivery and return the parcel to {brand}.",
    hinglish: "Hum yeh delivery cancel karke parcel {brand} ko return kar denge.",
    hi: "हम यह डिलीवरी रद्द करके पार्सल {brand} को वापस भेज देंगे।",
    ta: "இந்த டெலிவரியை ரத்து செய்து, பார்சலை {brand}-க்கு திருப்பி அனுப்புவோம்.",
  },
  not_ordered_note: {
    en: "Sorry about that. Sometimes a family member places the order.",
    hinglish: "Maaf kijiye. Kabhi kabhi ghar ke kisi aur ne order kiya hota hai.",
    hi: "माफ़ कीजिए। कभी-कभी घर के किसी और सदस्य ने ऑर्डर किया होता है।",
    ta: "மன்னிக்கவும். சில நேரம் வீட்டில் வேறு யாராவது ஆர்டர் செய்திருக்கலாம்.",
  },
  is_correct: {
    en: "Is this correct? Please reply YES to confirm.",
    hinglish: "Kya yeh sahi hai? Confirm karne ke liye HAAN likhein.",
    hi: "क्या यह सही है? पुष्टि के लिए हाँ लिखें।",
    ta: "இது சரியா? உறுதி செய்ய ஆம் என அனுப்புங்கள்.",
  },
  done_reattempt: {
    en: "Done. Your delivery is booked for {day}, in the {slot}.",
    hinglish: "Ho gaya. Aapki delivery {day}, {slot} ke liye book ho gayi hai.",
    hi: "हो गया। आपकी डिलीवरी {day}, {slot} के लिए बुक हो गई है।",
    ta: "முடிந்தது. உங்கள் டெலிவரி {day}, {slot} பதிவு செய்யப்பட்டது.",
  },
  done_address: {
    en: "Done. Your address is updated.",
    hinglish: "Ho gaya. Aapka address update ho gaya hai.",
    hi: "हो गया। आपका पता अपडेट हो गया है।",
    ta: "முடிந்தது. உங்கள் முகவரி மாற்றப்பட்டது.",
  },
  done_prepaid: {
    en: "Done. Your order is now set to online payment. The payment link will come to you separately.",
    hinglish: "Ho gaya. Aapka order ab online payment par hai. Payment link aapko alag se milega.",
    hi: "हो गया। आपका ऑर्डर अब ऑनलाइन भुगतान पर है। भुगतान लिंक आपको अलग से मिलेगा।",
    ta: "முடிந்தது. உங்கள் ஆர்டர் ஆன்லைன் கட்டணத்திற்கு மாற்றப்பட்டது. கட்டண லிங்க் தனியாக வரும்.",
  },
  done_rto: {
    en: "Done. The delivery is cancelled and the parcel will go back to {brand}. Thank you for telling us.",
    hinglish:
      "Ho gaya. Delivery cancel ho gayi hai aur parcel {brand} ko wapas jayega. Batane ke liye dhanyavaad.",
    hi: "हो गया। डिलीवरी रद्द हो गई है और पार्सल {brand} को वापस जाएगा। बताने के लिए धन्यवाद।",
    ta: "முடிந்தது. டெலிவரி ரத்து செய்யப்பட்டது, பார்சல் {brand}-க்கு திரும்பும். தெரிவித்ததற்கு நன்றி.",
  },
  optional_slot: {
    en: "If you want a particular day and time, just tell me.",
    hinglish: "Agar koi khaas din aur time chahiye, to bata dijiye.",
    hi: "अगर कोई खास दिन और समय चाहिए, तो बता दीजिए।",
    ta: "குறிப்பிட்ட நாள், நேரம் வேண்டுமானால் சொல்லுங்கள்.",
  },
  saving: {
    en: "Got it. Our system is slow right now, so this is not confirmed yet. I will message you here once it is saved.",
    hinglish:
      "Samajh gaya. Abhi system slow hai, isliye yeh confirm nahi hua hai. Save hote hi main yahan message karunga.",
    hi: "समझ गया। अभी सिस्टम धीमा है, इसलिए यह पक्का नहीं हुआ है। सेव होते ही मैं यहाँ संदेश भेजूँगा।",
    ta: "புரிந்தது. இப்போது சிஸ்டம் மெதுவாக உள்ளது, எனவே இது இன்னும் உறுதியாகவில்லை. பதிவானதும் இங்கே தெரிவிக்கிறேன்.",
  },
  save_failed: {
    en: "I could not save this change. Our delivery team will look at it and message you here.",
    hinglish: "Main yeh change save nahi kar paya. Hamari delivery team ise dekhkar yahan message karegi.",
    hi: "मैं यह बदलाव सेव नहीं कर पाया। हमारी डिलीवरी टीम इसे देखकर यहाँ संदेश भेजेगी।",
    ta: "இந்த மாற்றத்தைப் பதிவு செய்ய முடியவில்லை. எங்கள் டெலிவரி குழு பார்த்து இங்கே தெரிவிக்கும்.",
  },
  handoff: {
    en: "I am passing this to our delivery team. They will message you here.",
    hinglish: "Main yeh hamari delivery team ko de raha hoon. Woh aapko yahan message karenge.",
    hi: "मैं यह हमारी डिलीवरी टीम को दे रहा हूँ। वे आपको यहाँ संदेश भेजेंगे।",
    ta: "இதை எங்கள் டெலிவரி குழுவிடம் ஒப்படைக்கிறேன். அவர்கள் இங்கே உங்களுக்குச் செய்தி அனுப்புவார்கள்.",
  },
  already_booked: {
    en: "Your delivery is already booked for {day}, in the {slot}. To avoid a double booking I cannot change it myself.",
    hinglish:
      "Aapki delivery pehle se {day}, {slot} ke liye book hai. Double booking se bachne ke liye main ise khud nahi badal sakta.",
    hi: "आपकी डिलीवरी पहले से {day}, {slot} के लिए बुक है। दोहरी बुकिंग से बचने के लिए मैं इसे खुद नहीं बदल सकता।",
    ta: "உங்கள் டெலிவரி ஏற்கனவே {day}, {slot} பதிவாகியுள்ளது. இரட்டைப் பதிவைத் தவிர்க்க, இதை நானே மாற்ற முடியாது.",
  },
  ask_line1: {
    en: "Please send your house or flat number and street name.",
    hinglish: "Please apna house ya flat number aur street ka naam bhejiye.",
    hi: "कृपया अपना मकान या फ्लैट नंबर और गली का नाम भेजिए।",
    ta: "உங்கள் வீடு அல்லது பிளாட் எண்ணும் தெருப் பெயரும் அனுப்புங்கள்.",
  },
  ask_landmark: {
    en: "Which landmark is nearby? If there is none, reply NO LANDMARK.",
    hinglish: "Paas mein kaunsa landmark hai? Agar nahi hai to NO LANDMARK likhein.",
    hi: "पास में कौन सा लैंडमार्क है? अगर नहीं है तो 'लैंडमार्क नहीं' लिखें।",
    ta: "அருகில் என்ன அடையாளம் உள்ளது? இல்லையென்றால் NO LANDMARK என அனுப்புங்கள்.",
  },
  ask_pincode: {
    en: "What is the 6-digit pincode?",
    hinglish: "6 digit ka pincode kya hai?",
    hi: "6 अंकों का पिनकोड क्या है?",
    ta: "6 இலக்க பின்கோடு என்ன?",
  },
  bad_pincode: {
    en: "The pincode {pin} does not look right. Please send the correct 6-digit pincode.",
    hinglish: "Pincode {pin} sahi nahi lag raha. Please sahi 6 digit ka pincode bhejiye.",
    hi: "पिनकोड {pin} सही नहीं लग रहा। कृपया सही 6 अंकों का पिनकोड भेजिए।",
    ta: "பின்கோடு {pin} சரியாக இல்லை. சரியான 6 இலக்க பின்கோடு அனுப்புங்கள்.",
  },
  unserviceable: {
    en: "We do not deliver to pincode {pin}. Please check it, or send another address where we can deliver.",
    hinglish:
      "Pincode {pin} par hamari delivery nahi hai. Please ise check karein, ya koi doosra address bhejiye.",
    hi: "पिनकोड {pin} पर हमारी डिलीवरी नहीं है। कृपया इसे जाँचें, या कोई दूसरा पता भेजिए।",
    ta: "பின்கோடு {pin}-க்கு எங்கள் டெலிவரி இல்லை. சரிபார்க்கவும், அல்லது வேறு முகவரி அனுப்புங்கள்.",
  },
  no_promise: {
    en: "I am not able to offer any discount or refund.",
    hinglish: "Main koi discount ya refund nahi de sakta.",
    hi: "मैं कोई छूट या रिफंड नहीं दे सकता।",
    ta: "என்னால் தள்ளுபடி அல்லது ரீஃபண்ட் வழங்க முடியாது.",
  },
  offer_choice: {
    en: "Would you like us to deliver it on a new day, or return it?",
    hinglish: "Kya hum ise naye din deliver karein, ya return kar dein?",
    hi: "क्या हम इसे नए दिन डिलीवर करें, या वापस भेज दें?",
    ta: "இதை வேறு நாளில் டெலிவரி செய்யவா, அல்லது திருப்பி அனுப்பவா?",
  },
  off_topic: {
    en: "I can only help with your {brand} delivery.",
    hinglish: "Main sirf aapki {brand} delivery mein madad kar sakta hoon.",
    hi: "मैं केवल आपकी {brand} डिलीवरी में मदद कर सकता हूँ।",
    ta: "உங்கள் {brand} டெலிவரி தொடர்பாக மட்டுமே என்னால் உதவ முடியும்.",
  },
  unclear: {
    en: "Sorry, I did not understand that.",
    hinglish: "Maaf kijiye, main samajh nahi paya.",
    hi: "माफ़ कीजिए, मैं समझ नहीं पाया।",
    ta: "மன்னிக்கவும், எனக்குப் புரியவில்லை.",
  },
  what_change: {
    en: "No problem. What should I change?",
    hinglish: "Koi baat nahi. Kya badalna hai?",
    hi: "कोई बात नहीं। क्या बदलना है?",
    ta: "பரவாயில்லை. எதை மாற்ற வேண்டும்?",
  },
  close: {
    en: "We are sorry for the trouble. We will not take any more of your time. If you need help with this delivery, reply HELP and our support team will contact you here.",
    hinglish:
      "Takleef ke liye maaf kijiye. Hum aapka aur time nahi lenge. Is delivery mein madad chahiye ho to HELP likhein, hamari support team yahan sampark karegi.",
    hi: "तकलीफ़ के लिए माफ़ कीजिए। हम आपका और समय नहीं लेंगे। इस डिलीवरी में मदद चाहिए हो तो HELP लिखें, हमारी सपोर्ट टीम यहाँ संपर्क करेगी।",
    ta: "சிரமத்திற்கு மன்னிக்கவும். இனி உங்கள் நேரத்தை எடுக்க மாட்டோம். இந்த டெலிவரிக்கு உதவி வேண்டுமானால் HELP என அனுப்புங்கள், எங்கள் குழு இங்கே தொடர்பு கொள்ளும்.",
  },
  opted_out: {
    en: "You are opted out. We will not message you again.",
    hinglish: "Aapko opt out kar diya gaya hai. Hum aapko dobara message nahi karenge.",
    hi: "आपको सूची से हटा दिया गया है। हम आपको दोबारा संदेश नहीं भेजेंगे।",
    ta: "உங்களை பட்டியலிலிருந்து நீக்கிவிட்டோம். இனி உங்களுக்குச் செய்தி அனுப்ப மாட்டோம்.",
  },
  reminder: {
    en: "Just a reminder about your {brand} order. Reply here with a day and time for delivery, or tell us if something is wrong. This is our only reminder.",
    hinglish:
      "Aapke {brand} order ke baare mein ek reminder. Delivery ka din aur time yahan likhein, ya koi dikkat ho to batayein. Yeh hamara ek hi reminder hai.",
    hi: "आपके {brand} ऑर्डर के बारे में एक रिमाइंडर। डिलीवरी का दिन और समय यहाँ लिखें, या कोई दिक्कत हो तो बताएँ। यह हमारा एकमात्र रिमाइंडर है।",
    ta: "உங்கள் {brand} ஆர்டர் பற்றிய நினைவூட்டல். டெலிவரிக்கான நாள், நேரம் இங்கே அனுப்புங்கள், அல்லது ஏதேனும் பிரச்சனை இருந்தால் சொல்லுங்கள். இது எங்கள் ஒரே நினைவூட்டல்.",
  },
  who: {
    en: "I am Dellivery's automated assistant, the courier for your {brand} order.",
    hinglish: "Main Dellivery ka automated assistant hoon. Hum aapke {brand} order ke courier hain.",
    hi: "मैं Dellivery का ऑटोमेटेड असिस्टेंट हूँ। हम आपके {brand} ऑर्डर के कूरियर हैं।",
    ta: "நான் Dellivery-யின் தானியங்கி உதவியாளர். உங்கள் {brand} ஆர்டரின் கூரியர் நாங்கள்.",
  },
  item: {
    en: "The parcel is {item} from {brand}.",
    hinglish: "Parcel mein {brand} ka {item} hai.",
    hi: "पार्सल में {brand} का {item} है।",
    ta: "பார்சலில் {brand}-இன் {item} உள்ளது.",
  },
  amount: {
    en: "The amount due is ₹{amount}.",
    hinglish: "Aapko ₹{amount} dene hain.",
    hi: "आपको ₹{amount} देने हैं।",
    ta: "செலுத்த வேண்டிய தொகை ₹{amount}.",
  },
  time: {
    en: "I cannot give an exact time, only morning, afternoon or evening.",
    hinglish: "Main exact time nahi bata sakta, sirf subah, dopahar ya shaam.",
    hi: "मैं सटीक समय नहीं बता सकता, केवल सुबह, दोपहर या शाम।",
    ta: "சரியான நேரம் சொல்ல முடியாது, காலை, மதியம் அல்லது மாலை மட்டுமே.",
  },
  welcome: {
    en: "You are all set. Thank you.",
    hinglish: "Sab set hai. Dhanyavaad.",
    hi: "सब हो गया है। धन्यवाद।",
    ta: "எல்லாம் முடிந்தது. நன்றி.",
  },
  rto_booked: {
    en: "The return is already in progress.",
    hinglish: "Return pehle se process mein hai.",
    hi: "वापसी की प्रक्रिया पहले से चल रही है।",
    ta: "திருப்பி அனுப்பும் பணி ஏற்கனவே நடக்கிறது.",
  },
  settled: {
    en: "This delivery is already being handled, so there is nothing you need to do. Tell me here if something has changed.",
    hinglish:
      "Is delivery par kaam ho chuka hai, aapko kuch karne ki zarurat nahi hai. Kuch badla ho to yahan batayein.",
    hi: "इस डिलीवरी पर काम हो चुका है, आपको कुछ करने की ज़रूरत नहीं है। कुछ बदला हो तो यहाँ बताएँ।",
    ta: "இந்த டெலிவரி ஏற்கனவே கவனிக்கப்பட்டுவிட்டது, நீங்கள் எதுவும் செய்ய வேண்டியதில்லை. ஏதேனும் மாற்றம் இருந்தால் இங்கே சொல்லுங்கள்.",
  },
  greet: { en: "Hello {name}!", hinglish: "Namaste {name}!", hi: "नमस्ते {name}!", ta: "வணக்கம் {name}!" },
  desk_hello: {
    en: "Hello {name}, I am from the Dellivery team. I will help you with this delivery.",
    hinglish: "Hello {name}, main Dellivery team se hoon. Main is delivery mein aapki madad karunga.",
    hi: "नमस्ते {name}, मैं Dellivery टीम से हूँ। मैं इस डिलीवरी में आपकी मदद करूँगा।",
    ta: "வணக்கம் {name}, நான் Dellivery குழுவிலிருந்து பேசுகிறேன். இந்த டெலிவரிக்கு உதவுகிறேன்.",
  },
};
/** Tap-to-reply buttons. Each one is sent as ordinary text, so the agent reads it like a typed message. */
export const TAP = {
  yes: { en: "Yes, correct", hinglish: "Haan, sahi hai", hi: "हाँ, सही है", ta: "ஆம், சரி" },
  no: { en: "No, change it", hinglish: "Nahi, badalna hai", hi: "नहीं, बदलना है", ta: "இல்லை, மாற்ற வேண்டும்" },
  deliver: {
    en: "Deliver again",
    hinglish: "Dobara deliver karo",
    hi: "दोबारा भेज दीजिए",
    ta: "மீண்டும் அனுப்புங்கள்",
  },
  give_back: { en: "Return it", hinglish: "Return kar do", hi: "वापस भेज दीजिए", ta: "திருப்பி அனுப்புங்கள்" },
  online: {
    en: "Pay online",
    hinglish: "Online pay karunga",
    hi: "ऑनलाइन भुगतान करूँगा",
    ta: "ஆன்லைனில் செலுத்துகிறேன்",
  },
  cash: { en: "I will pay cash", hinglish: "Cash dunga", hi: "नकद दूंगा", ta: "பணம் தருகிறேன்" },
  no_landmark: { en: "No landmark", hinglish: "Landmark nahi hai", hi: "लैंडमार्क नहीं है", ta: "அடையாளம் இல்லை" },
};
export const plainDay = (iso, l) =>
  `${DOW[l][weekday(iso)]}, ${Number(iso.slice(8))} ${MON[l === "hinglish" ? "en" : l][Number(iso.slice(5, 7)) - 1]}`;

export const say = (key, lang, v = {}) => R[key][lang].replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

const SLOT = {
  morning: { en: "morning", hinglish: "subah", hi: "सुबह", ta: "காலை" },
  afternoon: { en: "afternoon", hinglish: "dopahar", hi: "दोपहर", ta: "மதியம்" },
  evening: { en: "evening", hinglish: "shaam", hi: "शाम", ta: "மாலை" },
};
const REL = {
  0: { en: "today", hinglish: "aaj", hi: "आज", ta: "இன்று" },
  1: { en: "tomorrow", hinglish: "kal", hi: "कल", ta: "நாளை" },
  2: { en: "the day after tomorrow", hinglish: "parso", hi: "परसों", ta: "நாளை மறுநாள்" },
};
const DOW = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  hinglish: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
  ta: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"],
};
const MON = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  ta: [
    "ஜனவரி",
    "பிப்ரவரி",
    "மார்ச்",
    "ஏப்ரல்",
    "மே",
    "ஜூன்",
    "ஜூலை",
    "ஆகஸ்ட்",
    "செப்டம்பர்",
    "அக்டோபர்",
    "நவம்பர்",
    "டிசம்பர்",
  ],
};
export const slotName = (s, l) => SLOT[s][l];
/** "tomorrow (Monday, 28 Dec)": the relative word plus the real date, so a mix-up is easy to spot. */
export function dayName(iso, l, now) {
  const abs = `${DOW[l][weekday(iso)]}, ${Number(iso.slice(8))} ${MON[l === "hinglish" ? "en" : l][Number(iso.slice(5, 7)) - 1]}`;
  const rel = REL[dayDiff(iso, now)]?.[l];
  return rel ? `${rel} (${abs})` : abs;
}
export const listDays = (d, l) => d.map((x) => `${DOW[l][weekday(x)]} (${Number(x.slice(8))})`).join(", ");

const PROMISE =
  /\d+\s*(?:%|percent|प्रतिशत)|\b(?:refund\w*|discount\w*|cashback|coupon|free delivery|free shipping|money back|compensat\w*)\b|₹\s*\d+\s*(?:off|less)|छूट|रिफंड|रिफ़ंड|मुफ़्त|मुफ्त|தள்ளுபடி|ரீஃபண்ட்|இலவச/iu;
const DENIAL = /\b(?:not|no|cannot|can't|unable|nahi|nahin|don't|won't)\b|नहीं|முடியாது|இல்லை/iu;
/** True if a sentence offers money. Also runs on what the desk types, since a person made the 10% mistake. */
export const promisesMoney = (text) =>
  text.split(/[.!?।\n]+/).some((s) => PROMISE.test(s) && !DENIAL.test(s));
