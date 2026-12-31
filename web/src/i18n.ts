export type Lang = "en" | "hi";

const en = {
  days: "confirmed days in the last 12 months", toGo: "days to go for welfare board registration", eligible: "You have crossed 90 days",
  due: "Money due to you", earned: "Earned", paid: "Received", listen: "Listen",
  confirmThese: "Check and confirm", nothing: "Nothing waiting for you", yes: "Correct", no: "Wrong",
  logDay: "Add a day of work", logPay: "Add money received", site: "Site", date: "Date", wage: "Wage for a full day (₹)",
  full: "Full day", half: "Half day", amount: "Amount (₹)", save: "Save", join: "Join a site", code: "Site code",
  cert: "Make my certificate", certHelp: "Anyone can scan this to check your days. It shows no phone number or wages.",
  statement: "Wage statement", history: "History", pending: "waiting", confirmed: "confirmed", disputed: "disputed",
  queued: "saved on phone, will send when online", saved: "Saved. The other side must confirm it.", logout: "Log out",
  broken: "Some records were changed after signing. Do not rely on them.", offline: "Offline. Showing the last saved copy.",
  work: "Work", payment: "Payment", export: "Download my signed records", phoneKey: "This phone's key",
  lost: "Lost a phone? Change PIN", lostHelp: "This blocks every other phone and logs it out. Entries already signed stay valid.", oldPin: "Current PIN", newPin: "New PIN", secure: "Change PIN and block other phones", secured: "Done. Only this phone can sign now.", yourSites: "Your sites", joinCode: "join code", newSite: "New site name", addSite: "Add site", markDay: "Mark hazri", present: "Workers present", pickOne: "Pick at least one worker from this site", marked: "marked. Each worker must confirm.", workers: "Workers", shareCode: "Share a site code so workers can join.", dueShort: "due", cashToday: "Paid today (₹)", advance: "Advance taken", sureWrong: "Mark this entry as wrong? This cannot be undone.",
  statementFor: "Wage statement", totalsNote: "Totals count only entries confirmed by both sides.", workAt: "Work at", receivedBy: "Received", contractor: "Contractor", status: "Status", print: "Print / save PDF", back: "Back", recordPay: "Record payment",
};

const hi: typeof en = {
  days: "पिछले 12 महीनों में पक्के दिन", toGo: "दिन और चाहिए कल्याण बोर्ड पंजीकरण के लिए", eligible: "आपके 90 दिन पूरे हो गए",
  due: "आपका बकाया पैसा", earned: "कमाया", paid: "मिला", listen: "सुनें",
  confirmThese: "जाँचें और पक्का करें", nothing: "अभी कुछ बाकी नहीं", yes: "सही है", no: "गलत है",
  logDay: "काम का दिन जोड़ें", logPay: "मिला हुआ पैसा जोड़ें", site: "साइट", date: "तारीख", wage: "पूरे दिन की मज़दूरी (₹)",
  full: "पूरा दिन", half: "आधा दिन", amount: "रकम (₹)", save: "सेव करें", join: "साइट से जुड़ें", code: "साइट कोड",
  cert: "मेरा प्रमाणपत्र बनाएँ", certHelp: "कोई भी इसे स्कैन करके आपके दिन जाँच सकता है। इसमें फ़ोन नंबर या मज़दूरी नहीं दिखती।",
  statement: "मज़दूरी विवरण", history: "पुराना हिसाब", pending: "बाकी", confirmed: "पक्का", disputed: "विवादित",
  queued: "फ़ोन में सेव है, इंटरनेट आने पर भेजेंगे", saved: "सेव हो गया। दूसरे पक्ष को पक्का करना होगा।", logout: "बाहर निकलें",
  broken: "कुछ रिकॉर्ड बाद में बदले गए हैं। इन पर भरोसा न करें।", offline: "इंटरनेट नहीं है। पिछली सेव कॉपी दिख रही है।",
  work: "काम", payment: "भुगतान", export: "मेरे साइन किए रिकॉर्ड डाउनलोड करें", phoneKey: "इस फ़ोन की चाबी",
  lost: "फ़ोन खो गया? PIN बदलें", lostHelp: "बाकी सभी फ़ोन बंद हो जाएँगे। पहले साइन किए रिकॉर्ड सही रहेंगे।", oldPin: "अभी का PIN", newPin: "नया PIN", secure: "PIN बदलें और बाकी फ़ोन बंद करें", secured: "हो गया। अब सिर्फ़ यही फ़ोन साइन कर सकता है।", yourSites: "आपकी साइटें", joinCode: "जुड़ने का कोड", newSite: "नई साइट का नाम", addSite: "साइट जोड़ें", markDay: "हाज़री लगाएँ", present: "आज आए मज़दूर", pickOne: "इस साइट का कम से कम एक मज़दूर चुनें", marked: "की हाज़री लगी। हर मज़दूर को पक्का करना होगा।", workers: "मज़दूर", shareCode: "साइट कोड दें ताकि मज़दूर जुड़ सकें।", dueShort: "बकाया", cashToday: "आज दिया (₹)", advance: "लिया हुआ एडवांस", sureWrong: "इसे गलत बताना है? यह बाद में बदला नहीं जा सकता।",
  statementFor: "मज़दूरी विवरण", totalsNote: "कुल में सिर्फ़ दोनों पक्षों के पक्के रिकॉर्ड गिने गए हैं।", workAt: "काम", receivedBy: "मिला", contractor: "ठेकेदार", status: "स्थिति", print: "प्रिंट / PDF सेव करें", back: "वापस", recordPay: "भुगतान लिखें",
};

export const strings = { en, hi };
export type T = typeof en;

export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN");

export function speak(lang: Lang, days: number, duePaise: number) {
  const due = Math.round(duePaise / 100);
  const text = lang === "hi"
    ? `आपके ${days} दिन पक्के हैं। ${due < 0 ? `आपने ${-due} रुपये एडवांस लिया है` : `आपका बकाया ${due} रुपये है`}।`
    : `You have ${days} confirmed days. ${due < 0 ? `You have taken ${-due} rupees in advance` : `Money due to you is ${due} rupees`}.`;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "hi" ? "hi-IN" : "en-IN";
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// Server and network messages a Hindi user can meet. Anything missing falls back to English.
const hindiErrors: Record<string, string> = {
  "Failed to fetch": "इंटरनेट नहीं है। फिर कोशिश करें।",
  "Date cannot be in the future": "आगे की तारीख नहीं लिख सकते।",
  "Only the last 7 days can be logged": "सिर्फ़ पिछले 7 दिन लिखे जा सकते हैं।",
  "This day is already logged for this site": "इस साइट पर यह दिन पहले से लिखा है।",
  "Already resolved": "इसका जवाब पहले दिया जा चुका है।",
  "No site with that code": "इस कोड की कोई साइट नहीं है।",
  "Worker is not on this site": "मज़दूर इस साइट से जुड़ा नहीं है।",
  "No confirmed days yet": "अभी कोई पक्का दिन नहीं है।",
  "Wrong PIN": "PIN गलत है।",
  "Wrong number or PIN": "नंबर या PIN गलत है।",
  "This number is already registered": "यह नंबर पहले से जुड़ा है।",
  "Too many attempts. Try again in 15 minutes": "बहुत बार कोशिश हुई। 15 मिनट बाद फिर करें।",
  "Something went wrong": "कुछ गड़बड़ हुई। फिर कोशिश करें।",
  "This entry does not match what the other side signed": "यह रिकॉर्ड दूसरे पक्ष के साइन से मेल नहीं खाता।",
};
export const savedLang = () => (localStorage.getItem("hazri.lang") as Lang | null) ?? "hi";
export const explain = (message: string, lang: Lang = savedLang()) => (lang === "hi" ? hindiErrors[message] : undefined) ?? message;
