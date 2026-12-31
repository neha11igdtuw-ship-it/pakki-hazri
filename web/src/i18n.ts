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
  lost: "Lost a phone? Change PIN", lostHelp: "This blocks every other phone and logs it out. Entries already signed stay valid.", oldPin: "Current PIN", newPin: "New PIN", secure: "Change PIN and block other phones", secured: "Done. Only this phone can sign now.", yourSites: "Your sites", joinCode: "join code", newSite: "New site name", addSite: "Add site", markDay: "Mark hazri", present: "Workers present", pickOne: "Pick at least one worker from this site", marked: "marked. Each worker must confirm.", workers: "Workers", shareCode: "Share a site code so workers can join.", dueShort: "due", cashToday: "Cash paid today (₹)", recordPay: "Record payment",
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
  lost: "फ़ोन खो गया? PIN बदलें", lostHelp: "बाकी सभी फ़ोन बंद हो जाएँगे। पहले साइन किए रिकॉर्ड सही रहेंगे।", oldPin: "अभी का PIN", newPin: "नया PIN", secure: "PIN बदलें और बाकी फ़ोन बंद करें", secured: "हो गया। अब सिर्फ़ यही फ़ोन साइन कर सकता है।", yourSites: "आपकी साइटें", joinCode: "जुड़ने का कोड", newSite: "नई साइट का नाम", addSite: "साइट जोड़ें", markDay: "हाज़री लगाएँ", present: "आज आए मज़दूर", pickOne: "इस साइट का कम से कम एक मज़दूर चुनें", marked: "की हाज़री लगी। हर मज़दूर को पक्का करना होगा।", workers: "मज़दूर", shareCode: "साइट कोड दें ताकि मज़दूर जुड़ सकें।", dueShort: "बकाया", cashToday: "आज दिया नकद (₹)", recordPay: "भुगतान लिखें",
};

export const strings = { en, hi };
export type T = typeof en;

export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN");

export function speak(lang: Lang, days: number, duePaise: number) {
  const due = Math.round(duePaise / 100);
  const text = lang === "hi" ? `आपके ${days} दिन पक्के हैं। आपका बकाया ${due} रुपये है।` : `You have ${days} confirmed days. Money due to you is ${due} rupees.`;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "hi" ? "hi-IN" : "en-IN";
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
