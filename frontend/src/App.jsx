import { useEffect, useMemo, useState } from "react";
import {
  api,
  getRememberedEmail,
  getToken,
  setRememberedEmail,
  setToken
} from "./api";

const RANGES = [
  ["all", "All time"],
  ["1d", "Last 1 day"],
  ["2d", "Last 2 days"],
  ["3d", "Last 3 days"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["6m", "Last 6 months"],
  ["custom", "Custom"]
];

const QUICK_WORDS = ["abandon", "benevolent", "ephemeral", "ubiquitous", "pragmatic"];

const AVATAR_COLORS = [
  "#1a73e8",
  "#0f766e",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#16a34a",
  "#4f46e5"
];

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderBoldSentence(sentence, targets = []) {
  const text = String(sentence || "").replace(/\*\*/g, "");
  const words = targets
    .map((t) => String(t || "").trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (!text) return "—";
  if (!words.length) return text;

  const pattern = words
    .map((w) => {
      const escW = escapeRegExp(w);
      return /^[A-Za-z][A-Za-z\s-]*$/.test(w) ? `\\b${escW}\\b` : escW;
    })
    .join("|");

  try {
    const re = new RegExp(`(${pattern})`, "gi");
    const parts = text.split(re);
    return parts.map((part, i) =>
      i % 2 === 1 ? (
        <strong key={i} className="font-bold not-italic text-gray-900">
          {part}
        </strong>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  } catch {
    return text;
  }
}

export default function App() {
  const [tab, setTab] = useState("translate");

  // Language selection
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState("bn");

  // Auth state
  const [user, setUser] = useState(null);
  const [authScreen, setAuthScreen] = useState(false); // full-screen split login page
  const [authMode, setAuthMode] = useState("login"); // login | register | forgot | reset
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  // Forgot / Reset state
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetTokenInput, setResetTokenInput] = useState("");
  const [generatedToken, setGeneratedToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Search / Translate
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // History
  const [range, setRange] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [localQuery, setLocalQuery] = useState("");
  const [loadingList, setLoadingList] = useState(false);

  // PDF
  const [pdfBusy, setPdfBusy] = useState(false);

  // Profile
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileColor, setProfileColor] = useState("#1a73e8");
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);

  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "" });
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdErr, setPwdErr] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Restore logged-in user on load
  useEffect(() => {
    const remembered = getRememberedEmail();
    if (remembered) {
      setAuthForm((f) => ({ ...f, email: remembered }));
      setRememberMe(true);
    }

    const token = getToken();
    if (!token) return;

    let cancelled = false;
    api
      .me()
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          syncProfileFields(res.user);
        }
      })
      .catch((err) => {
        if (
          !cancelled &&
          (err.status === 401 || err.status === 403 || err.status === 404)
        ) {
          setToken("");
          setUser(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function syncProfileFields(u) {
    setProfileName(u?.name || "");
    setProfileBio(u?.bio || "");
    setProfileColor(u?.avatarColor || "#1a73e8");
  }

  // Load history
  useEffect(() => {
    if (tab !== "history" && tab !== "pdf") return;
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, range, user]);

  // Load profile stats
  useEffect(() => {
    if (tab !== "profile") return;
    setStatsLoading(true);
    api
      .stats()
      .then((data) => setStats(data))
      .catch(() => {})
      .finally(() => setStatsLoading(false));
  }, [tab, user]);

  function detectLang(text) {
    return /[\u0980-\u09FF]/.test(text || "") ? "bn" : "en";
  }

  function selectSource(lang) {
    setSourceLang(lang);
    if (lang !== "auto" && lang === targetLang) {
      setTargetLang(lang === "en" ? "bn" : "en");
    }
  }

  function selectTarget(lang) {
    setTargetLang(lang);
    if (sourceLang !== "auto" && sourceLang === lang) {
      setSourceLang(lang === "en" ? "bn" : "en");
    }
  }

  function swapLanguages() {
    const sample = word || current?.word || "";
    const effectiveSource =
      sourceLang === "auto" ? detectLang(sample) : sourceLang;

    const newSource = targetLang;
    const newTarget =
      effectiveSource === newSource
        ? newSource === "en"
          ? "bn"
          : "en"
        : effectiveSource;

    setSourceLang(newSource);
    setTargetLang(newTarget);
  }

  async function loadHistory(customFrom = from, customTo = to) {
    setLoadingList(true);
    setError("");
    try {
      const data = await api.list({ range, from: customFrom, to: customTo });
      setItems(Array.isArray(data) ? data : []);
      setSelected(new Set());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingList(false);
    }
  }

  async function handleSearch(e, explicitWord) {
    if (e?.preventDefault) e.preventDefault();
    const q = (explicitWord ?? word).trim();
    if (!q) return;

    const effectiveSource =
      sourceLang === "auto" ? detectLang(q) : sourceLang;

    const effectiveTarget =
      effectiveSource === targetLang
        ? targetLang === "en"
          ? "bn"
          : "en"
        : targetLang;

    if (effectiveTarget !== targetLang) setTargetLang(effectiveTarget);

    setBusy(true);
    setError("");
    setCopied(false);

    try {
      const saved = await api.search(q, {
        sourceLang: effectiveSource,
        targetLang: effectiveTarget
      });
      setCurrent(saved);
      setWord("");
      if (tab === "history" || tab === "pdf") loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    setAuthNotice("");
    try {
      const res =
        authMode === "login"
          ? await api.login({ email: authForm.email, password: authForm.password })
          : await api.register(authForm);

      setToken(res.token);
      setUser(res.user);
      syncProfileFields(res.user);

      if (rememberMe) setRememberedEmail(authForm.email);
      else setRememberedEmail("");

      setAuthForm({ name: "", email: "", password: "" });
      setAuthScreen(false);
      loadHistory();
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    setAuthNotice("");
    setGeneratedToken("");
    try {
      const res = await api.forgotPassword(forgotEmail);
      setGeneratedToken(res.resetToken || "");
      setResetTokenInput(res.resetToken || "");
      setAuthMode("reset");
      setAuthNotice("Reset token generated. Enter your new password below.");
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleResetSubmit(e) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    setAuthNotice("");
    try {
      const res = await api.resetPassword({
        email: forgotEmail,
        token: resetTokenInput,
        newPassword
      });
      setAuthMode("login");
      setNewPassword("");
      setResetTokenInput("");
      setGeneratedToken("");
      setAuthNotice(res.message || "Password reset successful. Please log in.");
      setAuthForm((f) => ({ ...f, email: forgotEmail }));
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }

  function logout() {
    setToken("");
    setUser(null);
    setItems([]);
    setSelected(new Set());
    setStats(null);
    setTab("translate");
  }

  function openAuth(mode = "login") {
    setAuthMode(mode);
    setAuthError("");
    setAuthNotice("");
    setShowPassword(false);
    setAuthScreen(true);
  }

  async function handleUpdateProfile(e) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg("");
    setProfileErr("");
    try {
      const res = await api.updateProfile({
        name: profileName,
        bio: profileBio,
        avatarColor: profileColor
      });
      if (res.token) setToken(res.token);
      setUser(res.user);
      syncProfileFields(res.user);
      setProfileMsg("Profile updated successfully.");
      setTimeout(() => setProfileMsg(""), 2500);
    } catch (err) {
      setProfileErr(err.message);
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwdBusy(true);
    setPwdMsg("");
    setPwdErr("");
    try {
      const res = await api.changePassword(pwdForm);
      setPwdMsg(res.message || "Password updated.");
      setPwdForm({ currentPassword: "", newPassword: "" });
      setTimeout(() => setPwdMsg(""), 3000);
    } catch (err) {
      setPwdErr(err.message);
    } finally {
      setPwdBusy(false);
    }
  }

  function toggleSelect(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === filteredItems.length && filteredItems.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredItems.map((x) => x._id)));
    }
  }

  async function deleteWord(id) {
    try {
      await api.remove(id);
      setItems((prev) => prev.filter((x) => x._id !== id));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (current?._id === id) setCurrent(null);
    } catch (e) {
      setError(e.message);
    }
  }

  async function downloadPdf(useSelectedOnly = true) {
    try {
      setPdfBusy(true);
      setError("");
      const payload = useSelectedOnly
        ? { ids: [...selected] }
        : { range, from, to };

      if (useSelectedOnly && selected.size === 0) {
        setError("Select at least 1 word first");
        return;
      }

      const blob = await api.pdf(payload);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wordvault.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setPdfBusy(false);
    }
  }

  function copyCurrent() {
    if (!current) return;
    const forms = (current.posTransformations || [])
      .map((t) => `${t.pos}: ${t.form}`)
      .join(", ");

    const text = `${current.word} — ${current.bengaliMeaning}
${current.englishMeaning ? `English Meaning: ${current.englishMeaning}\n` : ""}POS: ${(current.partsOfSpeech || []).join(", ")}
Transformations: ${forms || "—"}
Synonyms: ${(current.synonyms || []).join(", ")}
Antonyms: ${(current.antonyms || []).join(", ")}
Example: ${current.exampleSentence || ""}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const filteredItems = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (w) =>
        w.word?.toLowerCase().includes(q) ||
        w.bengaliMeaning?.toLowerCase().includes(q)
    );
  }, [items, localQuery]);

  const pdfPages = Math.max(1, Math.ceil(selected.size / 6));

  const inputPlaceholder =
    targetLang === "bn"
      ? sourceLang === "bn"
        ? "বাংলা শব্দ লিখুন (e.g. পরিত্যাগ)"
        : "Type an English word (e.g. benevolent)"
      : sourceLang === "bn"
      ? "বাংলা শব্দ লিখুন (e.g. আত্মবিশ্বাস)"
      : "Type an English word (e.g. confidence)";

  // ==================== FULL-SCREEN SPLIT AUTH PAGE ====================
  if (authScreen) {
    return (
      <div className="min-h-screen bg-[#eef1f6] p-4 md:p-8 flex items-center justify-center">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-2">
          {/* LEFT SIDE: FORM */}
          <div className="flex flex-col justify-center px-8 py-10 md:px-14">
            <div className="mb-8 flex items-center justify-between">
              <div
                onClick={() => setAuthScreen(false)}
                className="flex cursor-pointer items-center gap-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1a73e8] text-sm font-extrabold text-white">
                  W
                </div>
                <span className="text-lg font-bold tracking-tight text-[#1a73e8]">
                  wordvault
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAuthScreen(false)}
                className="text-xs font-medium text-gray-400 hover:text-gray-700"
              >
                ← Back to app
              </button>
            </div>

            {authMode === "login" && (
              <>
                <h1 className="text-2xl font-bold text-[#202124]">
                  Log in to your Account
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Welcome back! Select method to log in:
                </p>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setAuthNotice(
                        "Social login is not configured in this deployment. Use email/password below."
                      )
                    }
                    className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <GoogleLogo />
                    Google
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAuthNotice(
                        "Social login is not configured in this deployment. Use email/password below."
                      )
                    }
                    className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <FacebookLogo />
                    Facebook
                  </button>
                </div>

                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-gray-200" />
                  <span className="text-xs text-gray-400">
                    or continue with email
                  </span>
                  <div className="h-px flex-1 bg-gray-200" />
                </div>
              </>
            )}

            {authMode === "register" && (
              <>
                <h1 className="text-2xl font-bold text-[#202124]">
                  Create your Account
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Start building your BCS vocabulary vault today.
                </p>
                <div className="mt-6" />
              </>
            )}

            {authMode === "forgot" && (
              <>
                <h1 className="text-2xl font-bold text-[#202124]">
                  Forgot Password?
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Enter your registered email to generate a 15-minute reset token.
                </p>
                <div className="mt-6" />
              </>
            )}

            {authMode === "reset" && (
              <>
                <h1 className="text-2xl font-bold text-[#202124]">
                  Reset Password
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Enter the reset token and choose a new password.
                </p>
                <div className="mt-6" />
              </>
            )}

            {authNotice && (
              <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                {authNotice}
              </div>
            )}
            {authError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {authError}
              </div>
            )}

            {/* LOGIN / REGISTER FORM */}
            {(authMode === "login" || authMode === "register") && (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === "register" && (
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <UserIcon />
                    </span>
                    <input
                      required
                      value={authForm.name}
                      onChange={(e) =>
                        setAuthForm({ ...authForm, name: e.target.value })
                      }
                      placeholder="Full name"
                      className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                    />
                  </div>
                )}

                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <MailIcon />
                  </span>
                  <input
                    required
                    type="email"
                    value={authForm.email}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, email: e.target.value })
                    }
                    placeholder="Email"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                </div>

                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <LockIcon />
                  </span>
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    minLength={6}
                    value={authForm.password}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, password: e.target.value })
                    }
                    placeholder="Password"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-gray-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 accent-[#1a73e8]"
                    />
                    Remember me
                  </label>

                  {authMode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("forgot");
                        setAuthError("");
                        setAuthNotice("");
                        setForgotEmail(authForm.email || "");
                      }}
                      className="font-medium text-[#1a73e8] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="mt-2 w-full rounded-lg bg-[#1667d9] py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1256b8] disabled:opacity-50"
                >
                  {authBusy
                    ? "Please wait…"
                    : authMode === "login"
                    ? "Log in"
                    : "Create account"}
                </button>
              </form>
            )}

            {/* FORGOT PASSWORD FORM */}
            {authMode === "forgot" && (
              <form onSubmit={handleForgotSubmit} className="space-y-3">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <MailIcon />
                  </span>
                  <input
                    required
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Registered email"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-[#1667d9] py-2.5 text-sm font-semibold text-white hover:bg-[#1256b8] disabled:opacity-50"
                >
                  {authBusy ? "Generating token…" : "Generate reset token"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                    setAuthNotice("");
                  }}
                  className="w-full text-center text-xs font-medium text-gray-500 hover:text-gray-800"
                >
                  ← Back to login
                </button>
              </form>
            )}

            {/* RESET PASSWORD FORM */}
            {authMode === "reset" && (
              <form onSubmit={handleResetSubmit} className="space-y-3">
                {generatedToken && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <div className="font-semibold">Your reset token (valid 15 min):</div>
                    <div className="mt-1 break-all rounded bg-white/80 p-2 font-mono text-[11px] border border-amber-200">
                      {generatedToken}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(generatedToken)}
                      className="mt-1 text-[11px] font-semibold text-amber-800 underline"
                    >
                      Copy token
                    </button>
                  </div>
                )}

                <div>
                  <label className="text-xs font-medium text-gray-600">Email</label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Registered email"
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-600">Reset token</label>
                  <input
                    required
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2.5 font-mono text-xs outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                </div>

                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <LockIcon />
                  </span>
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-[#1a73e8] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-[#1667d9] py-2.5 text-sm font-semibold text-white hover:bg-[#1256b8] disabled:opacity-50"
                >
                  {authBusy ? "Resetting…" : "Reset password"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                  }}
                  className="w-full text-center text-xs font-medium text-gray-500 hover:text-gray-800"
                >
                  ← Back to login
                </button>
              </form>
            )}

            <div className="mt-6 text-center text-xs text-gray-500">
              {authMode === "login" ? (
                <>
                  Don't have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthNotice("");
                    }}
                    className="font-semibold text-[#1a73e8] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthNotice("");
                    }}
                    className="font-semibold text-[#1a73e8] hover:underline"
                  >
                    Log in
                  </button>
                </>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: BLUE BRAND PANEL (matches screenshot) */}
          <div className="relative hidden flex-col items-center justify-between bg-[#0b63e5] p-10 text-white md:flex">
            <div className="flex w-full justify-end">
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
                WordVault • BCS & Competitive Exams
              </span>
            </div>

            {/* Illustration */}
            <div className="relative flex items-center justify-center py-8">
              <div className="relative h-64 w-64 rounded-full bg-[#1b73e8]">
                {/* Connector lines */}
                <div className="absolute left-16 top-24 h-20 w-28 rounded-lg border-2 border-white/20" />
                <div className="absolute left-28 top-14 h-32 w-24 rounded-lg border-2 border-white/20" />

                {/* Floating icon circles */}
                <div className="absolute left-4 top-10 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-lg">
                  <SlackLikeIcon />
                </div>
                <div className="absolute left-2 top-32 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-lg">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1a73e8] text-white text-xs font-bold">
                    W
                  </div>
                </div>
                <div className="absolute left-8 top-48 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-lg">
                  <GoogleLogo />
                </div>

                {/* Dashboard preview card */}
                <div className="absolute right-0 top-12 w-40 rounded-xl bg-white p-3 text-gray-800 shadow-2xl">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-red-400" />
                    <span className="h-2 w-2 rounded-full bg-yellow-400" />
                    <span className="h-2 w-2 rounded-full bg-green-400" />
                  </div>
                  <div className="mt-2 space-y-2">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-blue-100 text-[10px] flex items-center justify-center font-bold text-blue-700">
                          {String.fromCharCode(64 + i)}
                        </div>
                        <div className="flex-1">
                          <div className="h-2 w-16 rounded bg-gray-200" />
                          <div className="mt-1 h-1.5 w-10 rounded bg-gray-100" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-xl font-bold">
                Connect with every application.
              </h2>
              <p className="mt-2 text-sm text-blue-100">
                Everything you need in an easily customizable dashboard.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <span className="h-2 w-2 rounded-full bg-white" />
                <span className="h-2 w-2 rounded-full bg-white/40" />
                <span className="h-2 w-2 rounded-full bg-white/40" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== MAIN APP ====================
  return (
    <div className="min-h-screen bg-white text-[#202124] flex flex-col">
      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-[#e0e0e0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-2.5 md:px-6">
          <div
            onClick={() => setTab("translate")}
            className="flex cursor-pointer items-center gap-2"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-600 text-white font-extrabold text-lg shadow-sm">
              W
            </div>
            <div className="leading-tight">
              <div className="text-[20px] font-semibold tracking-tight">
                Word<span className="text-[#1a73e8]">Vault</span>
              </div>
              <div className="hidden text-[10px] text-gray-500 sm:block">
                BCS & Competitive Exam Vocabulary
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <TabPill
              active={tab === "translate"}
              onClick={() => setTab("translate")}
              icon="translate"
              label="Search & Translate"
            />
            <TabPill
              active={tab === "history"}
              onClick={() => setTab("history")}
              icon="history"
              label="Vocabulary History"
            />
            <TabPill
              active={tab === "pdf"}
              onClick={() => setTab("pdf")}
              icon="pdf"
              label="PDF Studio"
            />
            <TabPill
              active={tab === "profile"}
              onClick={() => setTab("profile")}
              icon="profile"
              label="Profile"
            />
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab("profile")}
                  title="Open Profile"
                  className="flex items-center gap-2 rounded-full border border-transparent px-2 py-1 hover:border-gray-200 hover:bg-gray-50"
                >
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-white"
                    style={{ backgroundColor: user.avatarColor || "#1a73e8" }}
                  >
                    {(user.name || user.email || "U")[0].toUpperCase()}
                  </div>
                  <span className="hidden text-sm font-medium sm:inline">
                    {user.name}
                  </span>
                </button>
                <button
                  onClick={logout}
                  className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Logout
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={() => openAuth("login")}
                  className="rounded-full px-4 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-blue-50"
                >
                  Sign in
                </button>
                <button
                  onClick={() => openAuth("register")}
                  className="rounded-full bg-[#1a73e8] px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-[#1557b0]"
                >
                  Create account
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto px-4 pb-2 md:hidden">
          <TabPill
            active={tab === "translate"}
            onClick={() => setTab("translate")}
            icon="translate"
            label="Search"
          />
          <TabPill
            active={tab === "history"}
            onClick={() => setTab("history")}
            icon="history"
            label="History"
          />
          <TabPill
            active={tab === "pdf"}
            onClick={() => setTab("pdf")}
            icon="pdf"
            label="PDF"
          />
          <TabPill
            active={tab === "profile"}
            onClick={() => setTab("profile")}
            icon="profile"
            label="Profile"
          />
        </div>
      </header>

      {/* GUEST NOTICE */}
      {!user && (
        <div className="mx-auto mt-3 w-full max-w-[1280px] px-4 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2 text-xs text-blue-800">
            <span>
              You are browsing as <b>Guest</b>. Words are saved on this device.
              Sign in to keep your personal vocabulary synced everywhere.
            </span>
            <button
              onClick={() => openAuth("register")}
              className="rounded-full bg-[#1a73e8] px-3 py-1 text-white font-medium"
            >
              Sign in / Register
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button onClick={() => setError("")} className="font-bold">
              ×
            </button>
          </div>
        )}

        {/* TRANSLATE */}
        {tab === "translate" && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-1 border-b border-gray-200 pb-2 text-sm">
              {[
                ["auto", "Detect language"],
                ["en", "English"],
                ["bn", "Bengali"]
              ].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => selectSource(code)}
                  className={`rounded-full px-3 py-1.5 transition ${
                    sourceLang === code
                      ? "border-b-2 border-[#1a73e8] font-medium text-[#1a73e8]"
                      : "text-gray-500 hover:bg-gray-100"
                  }`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={swapLanguages}
                title="Swap languages"
                className="mx-2 flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-[#1a73e8]"
              >
                ⇄
              </button>

              {[
                ["bn", "Bengali"],
                ["en", "English"]
              ].map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => selectTarget(code)}
                  className={`rounded-full px-3 py-1.5 transition ${
                    targetLang === code
                      ? "border-b-2 border-[#1a73e8] font-medium text-[#1a73e8]"
                      : "text-gray-500 hover:bg-gray-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid min-h-[280px] grid-cols-1 overflow-hidden rounded-2xl border border-gray-200 shadow-sm md:grid-cols-2">
              <div className="flex flex-col justify-between border-b border-gray-200 bg-white p-5 md:border-b-0 md:border-r">
                <form onSubmit={handleSearch} className="flex flex-1 flex-col">
                  <textarea
                    value={word}
                    onChange={(e) => setWord(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSearch(e);
                      }
                    }}
                    placeholder={inputPlaceholder}
                    rows={4}
                    className={`w-full resize-none border-0 bg-transparent text-2xl font-medium text-[#202124] outline-none placeholder:text-gray-300 ${
                      /[\u0980-\u09FF]/.test(word) ? "font-bengali" : ""
                    }`}
                  />

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {QUICK_WORDS.map((w) => (
                      <button
                        type="button"
                        key={w}
                        onClick={() => handleSearch(null, w)}
                        className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-600 hover:border-blue-300 hover:bg-blue-50 hover:text-[#1a73e8]"
                      >
                        {w}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setWord("")}
                      className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
                      title="Clear"
                    >
                      ✕
                    </button>

                    <button
                      type="submit"
                      disabled={busy || !word.trim()}
                      className="rounded-full bg-[#1a73e8] px-6 py-2.5 text-sm font-medium text-white shadow hover:bg-[#1557b0] disabled:opacity-40"
                    >
                      {busy ? "Searching…" : "Search word"}
                    </button>
                  </div>
                </form>
              </div>

              <div className="flex flex-col justify-center bg-[#f0f4f9] p-5">
                {!current && !busy && (
                  <div className="text-center">
                    <div className="text-2xl font-medium text-gray-400">
                      {targetLang === "bn"
                        ? "Bengali Meaning & Vocabulary"
                        : "English Meaning & Vocabulary"}
                    </div>
                    <p className="mt-2 text-sm text-gray-500">
                      Enter a word on the left. You will get meanings, synonyms,
                      antonyms, parts of speech, transformations, and an example
                      sentence.
                    </p>
                  </div>
                )}

                {busy && (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-8 w-1/3 rounded bg-gray-300/70" />
                    <div className="h-10 w-1/2 rounded bg-gray-300/70" />
                    <div className="h-4 w-full rounded bg-gray-300/50" />
                    <div className="h-4 w-4/5 rounded bg-gray-300/50" />
                  </div>
                )}

                {!busy && current && (
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-3xl font-bold text-[#202124]">
                          {current.word}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {(current.partsOfSpeech || []).map((p) => (
                            <span
                              key={p}
                              className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-[#1a73e8]"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex gap-1">
                        <button
                          onClick={copyCurrent}
                          className="rounded-full px-2.5 py-1 text-xs font-medium text-[#1a73e8] hover:bg-blue-100"
                        >
                          {copied ? "Copied!" : "Copy"}
                        </button>
                        <button
                          onClick={() => toggleSelect(current._id)}
                          className="rounded-full px-2.5 py-1 text-xs font-medium text-[#1a73e8] hover:bg-blue-100"
                        >
                          {selected.has(current._id)
                            ? "Selected ✓"
                            : "Select for PDF"}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl bg-white p-4 shadow-sm">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        বাংলা অর্থ (Bengali Meaning)
                      </div>
                      <div className="font-bengali mt-1 text-2xl font-semibold text-[#1a73e8]">
                        {current.bengaliMeaning}
                      </div>
                    </div>

                    {current.englishMeaning && (
                      <div className="mt-3 rounded-xl bg-white p-3 shadow-sm">
                        <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                          English Meaning
                        </div>
                        <div className="mt-1 text-sm text-gray-800">
                          {current.englishMeaning}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 rounded-xl bg-white p-3 shadow-sm">
                      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Part of Speech Transformations
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(current.posTransformations || []).length ? (
                          current.posTransformations.map((t, i) => (
                            <span
                              key={`${t.pos}-${t.form}-${i}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs text-indigo-900"
                            >
                              <span className="font-semibold uppercase tracking-wide text-indigo-600">
                                {t.pos}
                              </span>
                              <span className="text-indigo-400">→</span>
                              <span className="font-bold">{t.form}</span>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-400">
                            No transformations available for this saved word.
                            Search it again to refresh.
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-white p-3 shadow-sm">
                        <div className="text-xs font-semibold text-emerald-700">
                          Synonyms
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(current.synonyms || []).length ? (
                            current.synonyms.map((s) => (
                              <span
                                key={s}
                                className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800"
                              >
                                {s}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-3 shadow-sm">
                        <div className="text-xs font-semibold text-rose-700">
                          Antonyms
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(current.antonyms || []).length ? (
                            current.antonyms.map((a) => (
                              <span
                                key={a}
                                className="rounded-md bg-rose-50 px-2 py-0.5 text-xs text-rose-800"
                              >
                                {a}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl bg-white p-3 shadow-sm">
                      <div className="text-xs font-semibold text-gray-500">
                        Example Sentence
                      </div>
                      <div className="mt-1 text-sm italic text-gray-700">
                        “
                        {renderBoldSentence(current.exampleSentence, [
                          current.word,
                          ...(current.posTransformations || []).map((t) => t.form)
                        ])}
                        ”
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-center gap-10">
              <CircleAction
                label="History"
                onClick={() => setTab("history")}
                icon={<HistoryIcon />}
              />
              <CircleAction
                label="Saved / PDF"
                onClick={() => setTab("pdf")}
                icon={<StarIcon />}
              />
            </div>
          </>
        )}

        {/* HISTORY */}
        {tab === "history" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold">My Vocabulary History</h2>
                <p className="text-sm text-gray-500">
                  {user
                    ? `Saved to account: ${user.email}`
                    : "Guest mode — saved locally in this browser session"}
                </p>
              </div>

              <button
                onClick={() => setTab("pdf")}
                className="rounded-full bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0]"
              >
                Open PDF Studio →
              </button>
            </div>

            <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                {RANGES.map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => setRange(v)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                      range === v
                        ? "bg-[#1a73e8] text-white shadow-sm"
                        : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {range === "custom" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                  />
                  <span className="text-sm text-gray-500">to</span>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    onClick={() => loadHistory(from, to)}
                    className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-white"
                  >
                    Apply custom range
                  </button>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="Filter saved words…"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                />
                <button
                  onClick={toggleSelectAll}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  {selected.size === filteredItems.length &&
                  filteredItems.length > 0
                    ? "Clear selection"
                    : "Select all"}
                </button>
                <button
                  onClick={() => downloadPdf(true)}
                  disabled={!selected.size || pdfBusy}
                  className="rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                >
                  {pdfBusy ? "Generating…" : `Download PDF (${selected.size})`}
                </button>
              </div>
            </div>

            {loadingList ? (
              <div className="grid gap-3 md:grid-cols-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-40 animate-pulse rounded-2xl bg-gray-100"
                  />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 p-10 text-center text-gray-500">
                No saved words in this date range yet. Search a word first.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredItems.map((w) => (
                  <article
                    key={w._id}
                    className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold">{w.word}</h3>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(w.partsOfSpeech || []).map((p) => (
                            <span
                              key={p}
                              className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#1a73e8]"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected.has(w._id)}
                          onChange={() => toggleSelect(w._id)}
                          className="h-4 w-4 accent-[#1a73e8]"
                        />
                        <button
                          onClick={() => deleteWord(w._id)}
                          className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="font-bengali mt-2 text-xl font-semibold text-[#1a73e8]">
                      {w.bengaliMeaning}
                    </div>

                    {w.englishMeaning && (
                      <div className="mt-1 text-xs text-gray-700">
                        {w.englishMeaning}
                      </div>
                    )}

                    {(w.posTransformations || []).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {w.posTransformations.map((t, i) => (
                          <span
                            key={`${t.pos}-${t.form}-${i}`}
                            className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-900"
                          >
                            <span className="font-semibold uppercase text-indigo-600">
                              {t.pos}:
                            </span>{" "}
                            <span className="font-bold">{t.form}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <dl className="mt-2 space-y-1 text-xs text-gray-600">
                      <div>
                        <dt className="inline font-semibold text-emerald-700">
                          Synonyms:{" "}
                        </dt>
                        <dd className="inline">
                          {(w.synonyms || []).join(", ") || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-rose-700">
                          Antonyms:{" "}
                        </dt>
                        <dd className="inline">
                          {(w.antonyms || []).join(", ") || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold">Example: </dt>
                        <dd className="inline italic">
                          “
                          {renderBoldSentence(w.exampleSentence, [
                            w.word,
                            ...(w.posTransformations || []).map((t) => t.form)
                          ])}
                          ”
                        </dd>
                      </div>
                      <div className="pt-1 text-[11px] text-gray-400">
                        Saved: {new Date(w.createdAt).toLocaleString()}
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PDF STUDIO */}
        {tab === "pdf" && (
          <div className="mx-auto max-w-3xl">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-2xl font-semibold">PDF Studio (A4 • 2×3)</h2>
              <p className="mt-1 text-sm text-gray-500">
                Each page holds exactly <b>6 words</b> in a{" "}
                <b>2 columns × 3 rows</b> portrait A4 layout with Bengali Unicode
                font embedded, POS transformations, and bolded example words.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">
                    Step 1 — Choose date range
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {RANGES.map(([v, label]) => (
                      <button
                        key={v}
                        onClick={() => setRange(v)}
                        className={`rounded-full px-3 py-1.5 text-sm ${
                          range === v
                            ? "bg-[#1a73e8] text-white"
                            : "border border-gray-200 bg-white text-gray-700"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {range === "custom" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={from}
                        onChange={(e) => setFrom(e.target.value)}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                      />
                      <span>to</span>
                      <input
                        type="date"
                        value={to}
                        onChange={(e) => setTo(e.target.value)}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                      />
                      <button
                        onClick={() => loadHistory(from, to)}
                        className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm text-white"
                      >
                        Load range
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[#f0f4f9] p-4">
                  <div className="text-sm font-medium">
                    Selected words: <b>{selected.size}</b> / Total loaded:{" "}
                    <b>{filteredItems.length}</b>
                  </div>
                  <div className="text-xs text-gray-600">
                    Estimated PDF pages: <b>{pdfPages}</b> (6 per page)
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => setTab("history")}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                    >
                      Pick words from History
                    </button>
                    <button
                      onClick={toggleSelectAll}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                    >
                      {selected.size === filteredItems.length &&
                      filteredItems.length > 0
                        ? "Unselect all"
                        : "Select all loaded"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => downloadPdf(true)}
                    disabled={!selected.size || pdfBusy}
                    className="rounded-xl bg-[#1a73e8] px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-[#1557b0] disabled:opacity-40"
                  >
                    {pdfBusy
                      ? "Generating PDF…"
                      : `Download selected (${selected.size})`}
                  </button>

                  <button
                    onClick={() => downloadPdf(false)}
                    disabled={pdfBusy}
                    className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
                  >
                    Download entire selected range
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PROFILE */}
        {tab === "profile" && (
          <div className="mx-auto max-w-4xl space-y-6">
            {!user ? (
              <div className="rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-8 text-center shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1a73e8] text-2xl font-bold text-white">
                  W
                </div>
                <h2 className="mt-4 text-2xl font-bold">
                  Sign in to view your profile
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
                  Create a free account to sync your vocabulary across devices,
                  track your learning statistics, and edit your profile.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    onClick={() => openAuth("login")}
                    className="rounded-full border border-[#1a73e8] bg-white px-5 py-2 text-sm font-medium text-[#1a73e8] hover:bg-blue-50"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => openAuth("register")}
                    className="rounded-full bg-[#1a73e8] px-5 py-2 text-sm font-medium text-white hover:bg-[#1557b0]"
                  >
                    Create account
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
                  <div
                    className="h-24"
                    style={{
                      background: `linear-gradient(90deg, ${
                        user.avatarColor || "#1a73e8"
                      }, #4f46e5)`
                    }}
                  />
                  <div className="px-6 pb-6">
                    <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
                      <div className="flex items-end gap-4">
                        <div
                          className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-3xl font-bold text-white shadow-md"
                          style={{
                            backgroundColor: user.avatarColor || "#1a73e8"
                          }}
                        >
                          {(user.name || user.email || "U")[0].toUpperCase()}
                        </div>
                        <div className="pb-1">
                          <h2 className="text-2xl font-bold text-gray-900">
                            {user.name}
                          </h2>
                          <p className="text-sm text-gray-500">{user.email}</p>
                          {user.bio && (
                            <p className="mt-1 max-w-md text-xs text-gray-600">
                              {user.bio}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => setTab("history")}
                          className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          History
                        </button>
                        <button
                          onClick={() => setTab("pdf")}
                          className="rounded-full bg-[#1a73e8] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#1557b0]"
                        >
                          PDF Studio
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-4 text-xs text-gray-500">
                      <span>
                        <b>Member since:</b>{" "}
                        {user.createdAt
                          ? new Date(user.createdAt).toLocaleDateString()
                          : "—"}
                      </span>
                      <span>
                        <b>Account status:</b>{" "}
                        <span className="font-medium text-emerald-600">
                          Active
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <StatCard
                    label="Total Words"
                    value={statsLoading ? "…" : stats?.totalWords ?? 0}
                    color="blue"
                  />
                  <StatCard
                    label="Last 7 Days"
                    value={statsLoading ? "…" : stats?.last7Days ?? 0}
                    color="emerald"
                  />
                  <StatCard
                    label="Last 30 Days"
                    value={statsLoading ? "…" : stats?.last30Days ?? 0}
                    color="indigo"
                  />
                  <StatCard
                    label="POS Forms Saved"
                    value={statsLoading ? "…" : stats?.transformationsCount ?? 0}
                    color="purple"
                  />
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-semibold">Edit Profile</h3>
                    <p className="text-xs text-gray-500">
                      Update your display name, bio, and avatar color.
                    </p>

                    <form onSubmit={handleUpdateProfile} className="mt-4 space-y-3">
                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          Full Name
                        </label>
                        <input
                          required
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          Short Bio
                        </label>
                        <textarea
                          rows={2}
                          maxLength={240}
                          value={profileBio}
                          onChange={(e) => setProfileBio(e.target.value)}
                          placeholder="e.g. BCS 47 aspirant from Dhaka"
                          className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          Avatar Color
                        </label>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {AVATAR_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setProfileColor(c)}
                              className={`h-8 w-8 rounded-full border-2 ${
                                profileColor === c
                                  ? "border-gray-900 scale-110"
                                  : "border-white shadow"
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          Email (read-only)
                        </label>
                        <input
                          disabled
                          value={user.email}
                          className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
                        />
                      </div>

                      {profileErr && (
                        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                          {profileErr}
                        </div>
                      )}
                      {profileMsg && (
                        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                          {profileMsg}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={profileBusy}
                        className="rounded-xl bg-[#1a73e8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1557b0] disabled:opacity-50"
                      >
                        {profileBusy ? "Saving…" : "Save changes"}
                      </button>
                    </form>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-semibold">Change Password</h3>
                    <p className="text-xs text-gray-500">
                      Use at least 6 characters.
                    </p>

                    <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          Current Password
                        </label>
                        <input
                          required
                          type="password"
                          value={pwdForm.currentPassword}
                          onChange={(e) =>
                            setPwdForm({
                              ...pwdForm,
                              currentPassword: e.target.value
                            })
                          }
                          className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          New Password
                        </label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={pwdForm.newPassword}
                          onChange={(e) =>
                            setPwdForm({
                              ...pwdForm,
                              newPassword: e.target.value
                            })
                          }
                          className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                        />
                      </div>

                      {pwdErr && (
                        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                          {pwdErr}
                        </div>
                      )}
                      {pwdMsg && (
                        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                          {pwdMsg}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={pwdBusy}
                        className="rounded-xl border border-gray-900 bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50"
                      >
                        {pwdBusy ? "Updating…" : "Update password"}
                      </button>
                    </form>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Recently Saved Words</h3>
                    <button
                      onClick={() => setTab("history")}
                      className="text-xs font-medium text-[#1a73e8] hover:underline"
                    >
                      View all →
                    </button>
                  </div>

                  {!stats?.recentWords?.length ? (
                    <p className="mt-3 text-sm text-gray-500">
                      No words saved yet. Search a word from Search & Translate.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-gray-100">
                      {stats.recentWords.map((w) => (
                        <li
                          key={w._id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                        >
                          <div>
                            <div className="font-semibold">{w.word}</div>
                            <div className="font-bengali text-sm text-[#1a73e8]">
                              {w.bengaliMeaning}
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-gray-400">
                            {new Date(w.createdAt).toLocaleString()}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={logout}
                    className="rounded-full border border-red-200 bg-red-50 px-5 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
                  >
                    Logout from account
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-gray-200 py-4 text-center text-xs text-gray-400">
        WordVault — Smart Vocabulary Builder for BCS & Competitive Exams
      </footer>
    </div>
  );
}

/* ---------- Small UI pieces & Icons ---------- */

function StatCard({ label, value, color = "blue" }) {
  const colors = {
    blue: "from-blue-50 to-white border-blue-100 text-[#1a73e8]",
    emerald: "from-emerald-50 to-white border-emerald-100 text-emerald-700",
    indigo: "from-indigo-50 to-white border-indigo-100 text-indigo-700",
    purple: "from-purple-50 to-white border-purple-100 text-purple-700"
  };
  return (
    <div
      className={`rounded-2xl border bg-gradient-to-br p-4 shadow-sm ${colors[color]}`}
    >
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-1 text-3xl font-extrabold ${colors[color]}`}>
        {value}
      </div>
    </div>
  );
}

function TabPill({ active, onClick, label, icon }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
        active
          ? "bg-[#e8f0fe] text-[#1a73e8]"
          : "text-gray-600 hover:bg-gray-100"
      }`}
    >
      {icon === "translate" && <TranslateIcon />}
      {icon === "history" && <HistoryIcon />}
      {icon === "pdf" && <PdfIcon />}
      {icon === "profile" && <ProfileIcon />}
      {label}
    </button>
  );
}

function CircleAction({ label, onClick, icon }) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2">
      <div className="flex h-16 w-16 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-600 shadow-sm transition group-hover:border-[#1a73e8] group-hover:text-[#1a73e8]">
        {icon}
      </div>
      <span className="text-xs font-medium text-gray-600 group-hover:text-[#1a73e8]">
        {label}
      </span>
    </button>
  );
}

function TranslateIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 5h7M7.5 5v2c0 3.5-2 6.5-4 8M5 10c1.5 2 4 4 7 5" />
      <path d="M13 19l4-9 4 9M14.5 16h5" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l2.9 6 6.6.9-4.8 4.6 1.1 6.5L12 17.8 6.2 21l1.1-6.5L2.5 9.9 9.1 9 12 3z" />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h2a2 2 0 0 1 0 4H8v-4zM14 13v4M18 13h-2v4M16 15h2" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-3.2 4.2" />
      <path d="M6.2 6.2A18.6 18.6 0 0 0 2 12s3.5 7 10 7c1.2 0 2.3-.2 3.3-.6" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.1 17.7 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.4c-.5 2.9-2.1 5.4-4.5 7.1l7.1 5.5c4.1-3.8 7.1-9.4 7.1-16.6z"/>
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A23.9 23.9 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/>
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.3-4.6 2.1-8.8 2.1-6.3 0-11.6-3.6-13.5-9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
    </svg>
  );
}

function FacebookLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="#1877F2">
      <path d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.6 4.5-4.6 1.3 0 2.6.2 2.6.2v2.9h-1.5c-1.5 0-1.9.9-1.9 1.8V12h3.3l-.5 3.5h-2.8v8.4A12 12 0 0 0 24 12z" />
    </svg>
  );
}

function SlackLikeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="6" r="2.2" fill="#36C5F0" />
      <circle cx="18" cy="12" r="2.2" fill="#2EB67D" />
      <circle cx="12" cy="18" r="2.2" fill="#ECB22E" />
      <circle cx="6" cy="12" r="2.2" fill="#E01E5A" />
    </svg>
  );
}