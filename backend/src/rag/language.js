const HINGLISH = new Set(("kya hai hain kab kahan kaise kitna kitni kitne kaun kyu kyun nahi nhi mujhe mera meri hamara " +
  "batao bataiye chahiye milega milegi hoga hogi karna karu karein wala wali liye aur bhi tak se ka ki ke ko mein").split(" "));

// Words that do not occur in ordinary English, so one is enough.
const STRONG = /\b(kya|kab|kaise|kitn[aei]|kahan|batao|bataiye|chahiye|milega|milegi|hoga|hogi|nahi|mujhe)\b/i;

function detectLanguage(text) {
  if (/[ऀ-ॿ]/.test(text)) return "hindi";
  const words = String(text).toLowerCase().match(/[a-z]+/g) || [];
  const hits = words.filter(w => HINGLISH.has(w)).length;
  return STRONG.test(text) || hits >= 2 || (hits === 1 && words.length <= 4) ? "hinglish" : "english";
}

const NOT_FOUND = {
  english: "I don't have information about that.\nPlease contact the Student Section for assistance.",
  hindi: "मेरे पास इसकी जानकारी नहीं है।\nसहायता के लिए कृपया स्टूडेंट सेक्शन से संपर्क करें।",
  hinglish: "Mere paas iski information nahi hai.\nHelp ke liye please Student Section se contact karein.",
};

const GREETING = {
  english: "Hello! Ask me about exams, fees, notices, placements and more.",
  hindi: "नमस्ते! परीक्षा, फीस, नोटिस या प्लेसमेंट के बारे में पूछिए।",
  hinglish: "Hello! Exams, fees, notices ya placements ke baare mein poochiye.",
};

const GREETINGS = /^(hi+|hey+|hello+|helo|yo|sup|namaste|नमस्ते|good (morning|afternoon|evening))[\s!.?]*$/i;
const THANKS = /^(ok(ay)?|thanks|thank you|thankyou|dhanyavad|धन्यवाद|bye)[\s!.?]*$/i;

function smallTalk(text) {
  const message = text.trim();
  if (GREETINGS.test(message)) return GREETING[/नमस्ते/.test(message) ? "hindi" : /namaste/i.test(message) ? "hinglish" : "english"];
  if (THANKS.test(message)) return "You're welcome!";
  return null;
}

module.exports = { detectLanguage, smallTalk, NOT_FOUND };
