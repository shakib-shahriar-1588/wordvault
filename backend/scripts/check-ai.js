import dotenv from "dotenv";
dotenv.config();

const { AI_API_URL, AI_API_KEY, AI_MODEL } = process.env;
if (!AI_API_URL || !AI_API_KEY) {
  console.error("AI_API_URL or AI_API_KEY missing in .env");
  process.exit(1);
}

const res = await fetch(AI_API_URL, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${AI_API_KEY}`
  },
  body: JSON.stringify({
    model: AI_MODEL || "gpt-4o-mini",
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content:
          "Return strict JSON only, no markdown. Fields: bengaliMeaning (string), synonyms (string[]), antonyms (string[]), partsOfSpeech (string[]), exampleSentence (string)."
      },
      { role: "user", content: "Word: abandon" }
    ]
  })
});

console.log("HTTP", res.status);
const text = await res.text();

if (!res.ok) {
  console.error("AI FAIL:", text.slice(0, 400));
  process.exit(1);
}

try {
  const data = JSON.parse(text);
  const content = data.choices?.[0]?.message?.content ?? "";
  const clean = content.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(clean);
  console.log("AI OK:", parsed);
} catch (e) {
  console.error("AI returned non-JSON:", e.message);
  console.error(text.slice(0, 400));
  process.exit(1);
}