import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: { type: String, required: true },
  bio: { type: String, default: "", maxlength: 240 },
  avatarColor: { type: String, default: "#1a73e8" },
  resetToken: { type: String, default: null, index: true },
  resetTokenExpires: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model("User", userSchema);