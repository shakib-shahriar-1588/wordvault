export async function enrichWord(rawWord, { sourceLang = "en", targetLang = "bn" } = {}) {
  const word = String(rawWord).trim();
  if (!word) throw new Error("Empty word");

  if (process.env.MOCK_ENRICH === "true") {
    return {
      word: word.toLowerCase(),
      bengaliMeaning: `(mock) ${word}`,
      englishMeaning: `(mock) ${word}`,
      synonyms: [],
      antonyms: [],
      partsOfSpeech: [],
      posTransformations: [
        { pos: "noun", form: `${word}ness` },
        { pos: "adjective", form: word.toLowerCase() },
        { pos: "adverb", form: `${word}ly` }
      ],
      exampleSentence: `This is an example sentence using ${word}.`
    };
  }

  const direction =
    targetLang === "bn"
      ? "Input may be English or Bengali. Return bengaliMeaning as accurate concise Bengali meaning, plus English synonyms, antonyms, partsOfSpeech, posTransformations, and a short simple English exampleSentence."
      : "Input may be Bengali or English. Return englishWord as the main English vocabulary word/equivalent (lowercase), bengaliMeaning as the Bengali word or Bengali explanation of input, englishMeaning as concise English meaning/definition, plus synonyms, antonyms, partsOfSpeech, posTransformations, and a short simple English exampleSentence.";

  const res = await fetch(process.env.AI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.AI_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gemini-3.5-flash-lite",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            `You are a competitive-exam (BCS) vocabulary assistant. Return STRICT JSON only, no markdown fences. ` +
            `Fields: ` +
            `bengaliMeaning (string), ` +
            `englishMeaning (string), ` +
            `englishWord (string, required when target is English), ` +
            `synonyms (string[] max 5), ` +
            `antonyms (string[] max 5), ` +
            `partsOfSpeech (string[]), ` +
            `posTransformations (array of objects {pos, form} showing morphological transformations of the word across parts of speech, e.g. noun/verb/adjective/adverb forms; include 2–4 relevant forms), ` +
            `exampleSentence (short simple English sentence that naturally uses the target word; do NOT include ** markers). ` +
            direction
        },
        {
          role: "user",
          content: `Word: ${word}\nSource language: ${sourceLang}\nTarget language: ${targetLang}`
        }
      ]
    })
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`AI HTTP ${res.status}: ${text.slice(0, 200)}`);

  const data = JSON.parse(text);
  let content = data.choices?.[0]?.message?.content ?? "{}";
  content = content.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("AI returned invalid JSON: " + content.slice(0, 200));
  }

  const finalWord =
    targetLang === "en"
      ? String(parsed.englishWord || parsed.word || word).trim().toLowerCase()
      : String(word).trim().toLowerCase();

  const bengaliMeaning =
    parsed.bengaliMeaning ||
    (/[\u0980-\u09FF]/.test(word) ? word : "(meaning unavailable)");

  // Normalize part-of-speech transformations
  const rawForms =
    parsed.posTransformations ||
    parsed.partOfSpeechTransformations ||
    parsed.wordForms ||
    parsed.forms ||
    [];

  let posTransformations = [];
  if (Array.isArray(rawForms)) {
    posTransformations = rawForms
      .map((item) => {
        if (typeof item === "string") {
          return { pos: "form", form: item.trim() };
        }
        return {
          pos: String(item.pos || item.partOfSpeech || item.type || "form").trim(),
          form: String(item.form || item.word || item.value || "").trim()
        };
      })
      .filter((x) => x.form);
  } else if (rawForms && typeof rawForms === "object") {
    posTransformations = Object.entries(rawForms)
      .filter(([, v]) => v)
      .map(([pos, form]) => ({ pos, form: String(form).trim() }));
  }

  // Remove any accidental ** markers from AI output; UI/PDF bolding is handled safely
  const exampleSentence = String(parsed.exampleSentence || "")
    .replace(/\*\*/g, "")
    .trim();

  return {
    word: finalWord,
    bengaliMeaning,
    englishMeaning: parsed.englishMeaning || "",
    synonyms: parsed.synonyms || [],
    antonyms: parsed.antonyms || [],
    partsOfSpeech: parsed.partsOfSpeech || [],
    posTransformations,
    exampleSentence
  };
}