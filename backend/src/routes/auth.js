import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../models/User.js";
import Word from "../models/Word.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(optionalAuth);

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), email: user.email, name: user.name },
    process.env.JWT_SECRET || "dev_secret",
    { expiresIn: "7d" }
  );
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    bio: user.bio || "",
    avatarColor: user.avatarColor || "#1a73e8",
    createdAt: user.createdAt
  };
}

function ownerFilter(req) {
  if (req.user?.id) return { userId: req.user.id };
  return { sessionId: req.headers["x-session-id"] || "anonymous" };
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: "Name, email and password are required" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ error: "Email already registered. Please login." });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash
    });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: publicUser(user)
    });
  } catch (e) {
    console.error("register error:", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = signToken(user);
    res.json({
      token,
      user: publicUser(user)
    });
  } catch (e) {
    console.error("login error:", e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-passwordHash");
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user: publicUser(user) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/auth/profile
router.put("/profile", requireAuth, async (req, res) => {
  try {
    const { name, bio, avatarColor } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Name is required" });
    }

    const update = {
      name: String(name).trim(),
      bio: bio !== undefined ? String(bio).slice(0, 240).trim() : undefined
    };

    if (avatarColor && /^#[0-9A-Fa-f]{6}$/.test(String(avatarColor))) {
      update.avatarColor = String(avatarColor);
    }

    const user = await User.findByIdAndUpdate(req.user.id, update, {
      new: true
    }).select("-passwordHash");

    if (!user) return res.status(404).json({ error: "User not found" });

    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (e) {
    console.error("profile update error:", e);
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/auth/password
router.put("/password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current and new password are required" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    const ok = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!ok) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();

    res.json({ ok: true, message: "Password updated successfully" });
  } catch (e) {
    console.error("password update error:", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/auth/forgot-password
// Generates a 15-minute reset token. Returns token in response so it works
// without SMTP configured. Wire Nodemailer/SendGrid here if you want emails.
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email?.trim()) {
      return res.status(400).json({ error: "Email is required" });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(404).json({ error: "No account found with this email" });
    }

    const resetToken = crypto.randomBytes(24).toString("hex");
    user.resetToken = resetToken;
    user.resetTokenExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    res.json({
      ok: true,
      message: "Reset token generated. Valid for 15 minutes.",
      resetToken
    });
  } catch (e) {
    console.error("forgot-password error:", e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const { email, token, newPassword } = req.body || {};
    if (!token?.trim() || !newPassword) {
      return res.status(400).json({ error: "Token and new password are required" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }

    const query = { resetToken: String(token).trim() };
    if (email?.trim()) query.email = String(email).trim().toLowerCase();

    const user = await User.findOne(query);
    if (!user) {
      return res.status(400).json({ error: "Invalid or already used reset token" });
    }
    if (!user.resetTokenExpires || user.resetTokenExpires < new Date()) {
      return res.status(400).json({ error: "Reset token has expired" });
    }

    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    user.resetToken = null;
    user.resetTokenExpires = null;
    await user.save();

    res.json({ ok: true, message: "Password reset successful. You can now log in." });
  } catch (e) {
    console.error("reset-password error:", e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/auth/stats
router.get("/stats", async (req, res) => {
  try {
    const filter = ownerFilter(req);
    const now = new Date();
    const d7 = new Date(now.getTime() - 7 * 864e5);
    const d30 = new Date(now.getTime() - 30 * 864e5);

    const [totalWords, last7Days, last30Days, recentWords] = await Promise.all([
      Word.countDocuments(filter),
      Word.countDocuments({ ...filter, createdAt: { $gte: d7 } }),
      Word.countDocuments({ ...filter, createdAt: { $gte: d30 } }),
      Word.find(filter).sort({ createdAt: -1 }).limit(5).lean()
    ]);

    let transformationsCount = 0;
    try {
      const agg = await Word.aggregate([
        { $match: filter },
        {
          $project: {
            count: {
              $size: {
                $ifNull: ["$posTransformations", []]
              }
            }
          }
        },
        { $group: { _id: null, total: { $sum: "$count" } } }
      ]);
      transformationsCount = agg?.[0]?.total || 0;
    } catch {
      transformationsCount = 0;
    }

    res.json({
      totalWords,
      last7Days,
      last30Days,
      transformationsCount,
      recentWords
    });
  } catch (e) {
    console.error("stats error:", e);
    res.status(500).json({ error: e.message });
  }
});

export default router;