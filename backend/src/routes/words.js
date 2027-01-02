import { Router } from "express";
import Word from "../models/Word.js";
import { enrichWord } from "../services/enrich.js";
import { generatePdf } from "../services/pdf.js";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();
router.use(optionalAuth);

function ownerFilter(req) {
  if (req.user?.id) return { userId: req.user.id };
  return { sessionId: req.headers["x-session-id"] || "anonymous" };
}

function buildFilter(req, { range, from, to } = {}) {
  const filter = { ...ownerFilter(req) };
  const now = new Date();
  const days = { "1d": 1, "2d": 2, "3d": 3, "7d": 7, "30d": 30, "6m": 180 };

  if (range && days[range]) {
    filter.createdAt = { $gte: new Date(now.getTime() - days[range] * 864e5) };
  } else if (range === "custom" && from && to) {
    const start = new Date(from);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    filter.createdAt = { $gte: start, $lte: end };
  }
  return filter;
}

// POST /api/words/search
router.post("/search", async (req, res) => {
  try {
    const { word, sourceLang = "en", targetLang = "bn" } = req.body || {};
    if (!word || !String(word).trim()) {
      return res.status(400).json({ error: "word is required" });
    }

    const enriched = await enrichWord(word, { sourceLang, targetLang });
    const owner = ownerFilter(req);

    // Remove previous record of the same word for this user/session
    // so the new search replaces it and moves to the front/top.
    await Word.deleteMany({
      ...owner,
      $or: [
        { word: enriched.word },
        { originalWord: String(word).trim().toLowerCase() }
      ]
    });

    const saved = await Word.create({
      ...enriched,
      sourceLang,
      targetLang,
      userId: req.user?.id || null,
      sessionId: req.headers["x-session-id"] || "anonymous",
      createdAt: new Date()
    });

    res.status(201).json(saved);
  } catch (e) {
    console.error("search error:", e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/words?range=all|1d|2d|3d|7d|30d|6m|custom
router.get("/", async (req, res) => {
  try {
    const filter = buildFilter(req, req.query);
    const words = await Word.find(filter).sort({ createdAt: -1 }).lean();
    res.json(words);
  } catch (e) {
    console.error("list error:", e);
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/words/:id
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await Word.findOneAndDelete({
      _id: req.params.id,
      ...ownerFilter(req)
    });
    if (!deleted) return res.status(404).json({ error: "not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error("delete error:", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/words/pdf
router.post("/pdf", async (req, res) => {
  try {
    const { ids, range, from, to } = req.body || {};

    let entries;
    if (Array.isArray(ids) && ids.length) {
      entries = await Word.find({
        _id: { $in: ids },
        ...ownerFilter(req)
      })
        .sort({ createdAt: 1 })
        .lean();
    } else {
      entries = await Word.find(buildFilter(req, { range, from, to }))
        .sort({ createdAt: 1 })
        .lean();
    }

    if (!entries.length) {
      return res.status(400).json({ error: "No vocabulary entries for PDF" });
    }

    const pdf = await generatePdf(entries);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=wordvault.pdf"
    });
    res.send(pdf);
  } catch (e) {
    console.error("pdf error:", e);
    res.status(500).json({ error: e.message });
  }
});

export default router;