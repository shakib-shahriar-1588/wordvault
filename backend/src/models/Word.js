import mongoose from "mongoose";

const wordSchema = new mongoose.Schema({
  word: { type: String, required: true, trim: true, lowercase: true },
  originalWord: { type: String, default: "" },
  wasCorrected: { type: Boolean, default: false },
  bengaliMeaning: { type: String, required: true },
  englishMeaning: { type: String, default: "" },
  synonyms: [String],
  antonyms: [String],
  partsOfSpeech: [String],
  posTransformations: [
    {
      pos: { type: String, default: "" },
      form: { type: String, default: "" }
    }
  ],
  exampleSentence: String,
  sourceLang: { type: String, default: "en" },
  targetLang: { type: String, default: "bn" },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
  sessionId: { type: String, index: true },
  createdAt: { type: Date, default: Date.now, index: true }
});

export default mongoose.model("Word", wordSchema);