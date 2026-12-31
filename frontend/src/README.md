# 📚 WordVault — Smart Vocabulary Builder for Competitive Exams

> **WordVault** is an AI-powered English-to-Bengali vocabulary builder designed for BCS, government job exams, university admission tests, and competitive exam candidates. It delivers structured meanings, synonyms, antonyms, POS transformations, automatic search history, date filtering, user profiles, and printable A4 (2×3) PDF study sheets.

[![Live App](https://img.shields.io/badge/Live%20App-Vercel-000000?style=for-the-badge&logo=vercel)](https://wordvault-one.vercel.app/)
[![Backend API](https://img.shields.io/badge/Backend%20API-Render-46E3B7?style=for-the-badge&logo=render)](https://wordvault-2tkh.onrender.com/health)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github)](https://github.com/shakib-shahriar-1588/wordvault)

---

## 🌐 Live Links

| Service | URL |
|---|---|
| **Frontend (Vercel)** | [https://wordvault-one.vercel.app/](https://wordvault-one.vercel.app/) |
| **Backend Health (Render)** | [https://wordvault-2tkh.onrender.com/health](https://wordvault-2tkh.onrender.com/health) |
| **GitHub Repository** | [https://github.com/shakib-shahriar-1588/wordvault](https://github.com/shakib-shahriar-1588/wordvault) |

> **Note:** Backend runs on Render's free tier, so the first request may take **30–60 seconds** to wake up.

---

## ✨ Features

- **AI Vocabulary Enrichment**
  - Bengali meaning (`বাংলা অর্থ`)
  - English definition
  - Synonyms & antonyms
  - Parts of speech (`noun`, `verb`, `adjective`, `adverb`, etc.)
  - **Part of Speech Transformations** (e.g. `benevolent` → `noun: benevolence`, `adverb: benevolently`)
  - Short example sentence with the **target word automatically bolded**

- **Google-Translate-Style Search UI**
  - Language bar: `Detect language | English | Bengali ⇄ Bengali | English`
  - Auto-detects Bengali vs. English input
  - One-click language swap (`⇄`)
  - Quick suggestion chips (`abandon`, `benevolent`, `ephemeral`, `ubiquitous`, `pragmatic`)
  - Copy result & "Select for PDF" directly from result card

- **Automatic Vocabulary History**
  - Every searched word is saved automatically in MongoDB
  - Synced to user account when logged in; local device session fallback for guests
  - Date filters: `Last 1 day`, `2 days`, `3 days`, `7 days`, `30 days`, `6 months`, `Custom date range`, `All time`
  - Instant local search, multi-select, delete

- **PDF Studio (A4 • 2×3 Layout)**
  - A4 portrait PDF
  - Strict **2 columns × 3 rows per page** (6 words per page)
  - Automatic pagination
  - Embedded **Noto Sans Bengali** Unicode font (no broken boxes)
  - Includes POS transformations, synonyms, antonyms, and bolded target word in example sentences

- **Authentication & Profile**
  - Split-screen Login / Register page
  - JWT authentication + `bcryptjs` password hashing
  - **Forgot Password / Reset Password** flow with 15-minute expiring tokens
  - **Editable Profile**: display name, short bio, avatar color picker
  - Learning stats dashboard: Total Words, Last 7 Days, Last 30 Days, POS Forms Saved
  - Change password & Recently Saved Words preview

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React (Vite), Tailwind CSS v4 |
| **Backend** | Node.js (ESM), Express.js |
| **Database** | MongoDB Atlas + Mongoose |
| **Authentication** | JWT (`jsonwebtoken`) + `bcryptjs` |
| **AI Service** | Google Gemini (`gemini-3.5-flash-lite`) via OpenAI-compatible API |
| **PDF Generator** | Puppeteer + HTML/CSS Template + Noto Sans Bengali |
| **Frontend Hosting** | Vercel |
| **Backend Hosting** | Render |

---

## 📁 Project Structure

```text
wordvault/
├── backend/
│   ├── fonts/
│   │   └── NotoSansBengali.woff2
│   ├── templates/
│   │   └── vocab.html                 # A4 2×3 PDF layout template
│   ├── src/
│   │   ├── index.js                   # Express server entry
│   │   ├── db.js                      # MongoDB connection
│   │   ├── middleware/
│   │   │   └── auth.js                # optionalAuth & requireAuth (JWT)
│   │   ├── models/
│   │   │   ├── User.js                # User schema (profile, reset token)
│   │   │   └── Word.js                # Vocabulary schema
│   │   ├── routes/
│   │   │   ├── auth.js                # Auth, Profile, Password, Stats
│   │   │   └── words.js               # Search, History, Delete, PDF
│   │   └── services/
│   │       ├── enrich.js              # Gemini vocabulary enrichment
│   │       └── pdf.js                 # Puppeteer PDF renderer
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx                    # Full SPA (Auth, Translate, History, PDF, Profile)
│   │   ├── api.js                     # Fetch wrapper + JWT/session headers
│   │   ├── index.css                  # Tailwind v4 + fonts
│   │   └── main.jsx
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── .gitignore
└── README.md