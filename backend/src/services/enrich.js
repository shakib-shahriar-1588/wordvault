export async function enrichWord(rawWord, { sourceLang = "en", targetLang = "bn" } = {}) {
  const original = String(rawWord).trim();
  if (!original) throw new Error("Empty word");

  const isBengaliInput = /[\u0980-\u09FF]/.test(original);
  const originalLower = original.toLowerCase();

  if (process.env.MOCK_ENRICH === "true") {
    return {
      word: originalLower,
      originalWord: originalLower,
      wasCorrected: false,
      bengaliMeaning: `(mock) ${original}`,
      englishMeaning: `(mock) ${original}`,
      synonyms: [],
      antonyms: [],
      partsOfSpeech: [],
      posTransformations: [
        { pos: "noun", form: `${originalLower}ness` },
        { pos: "adjective", form: originalLower },
        { pos: "adverb", form: `${originalLower}ly` }
      ],
      exampleSentence: `This is an example sentence using ${original}.`
    };
  }

  const direction =
    targetLang === "bn"
      ? "Input may be English (possibly misspelled) or Bengali. Auto-correct misspelled English to the intended standard English word. Return bengaliMeaning as accurate concise Bengali meaning, plus English synonyms, antonyms, partsOfSpeech, posTransformations, and a short simple English exampleSentence."
      : "Input may be Bengali or English (possibly misspelled). Return englishWord/correctedWord as the main English vocabulary word/equivalent (lowercase), bengaliMeaning as the Bengali word or Bengali explanation of input, englishMeaning as concise English meaning/definition, plus synonyms, antonyms, partsOfSpeech, posTransformations, and a short simple English exampleSentence.";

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
            `You are a competitive-exam (BCS) vocabulary assistant with spelling auto-correction. Return STRICT JSON only, no markdown fences. ` +
            `Fields: ` +
            `originalWord (string, exact input), ` +
            `correctedWord (string, properly spelled standard English target word; if input is already correct or Bengali, same as englishWord/input), ` +
            `wasCorrected (boolean, true ONLY if the input was a misspelled English word and you corrected its spelling), ` +
            `bengaliMeaning (string), ` +
            `englishMeaning (string), ` +
            `englishWord (string, required when target is English), ` +
            `synonyms (string[] max 5), ` +
            `antonyms (string[] max 5), ` +
            `partsOfSpeech (string[]), ` +
            `posTransformations (array of objects {pos, form} showing morphological transformations across parts of speech; include 2–4 relevant forms), ` +
            `exampleSentence (short simple English sentence naturally using the target corrected word; do NOT include ** markers). ` +
            direction
        },
        {
          role: "user",
          content: `Word: ${original}\nSource language: ${sourceLang}\nTarget language: ${targetLang}`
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

  const candidateWord =
    parsed.correctedWord || parsed.englishWord || parsed.word || original;
  const finalWord = String(candidateWord).trim().toLowerCase();

  const bengaliMeaning =
    parsed.bengaliMeaning ||
    (isBengaliInput ? original : "(meaning unavailable)");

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

  const exampleSentence = String(parsed.exampleSentence || "")
    .replace(/\*\*/g, "")
    .trim();

  const wasCorrected = !isBengaliInput &&
    (Boolean(parsed.wasCorrected) ||
      (finalWord.length > 0 && finalWord !== originalLower && /^[a-z][a-z\s-]*$/.test(finalWord)));

  return {
    word: finalWord || originalLower,
    originalWord: originalLower,
    wasCorrected,
    bengaliMeaning,
    englishMeaning: parsed.englishMeaning || "",
    synonyms: parsed.synonyms || [],
    antonyms: parsed.antonyms || [],
    partsOfSpeech: parsed.partsOfSpeech || [],
    posTransformations,
    exampleSentence
  };
}