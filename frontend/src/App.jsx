import { useEffect, useMemo, useState } from "react";
import { api, getToken, setToken } from "./api";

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
  const [tab, setTab] = useState("translate"); // translate | history | pdf | profile

  // Language selection
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState("bn");

  // Auth state
  const [user, setUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  // Search / Translate
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Vocabulary history
  const [range, setRange] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [localQuery, setLocalQuery] = useState("");
  const [loadingList, setLoadingList] = useState(false);

  // PDF state
  const [pdfBusy, setPdfBusy] = useState(false);

  // Profile state
  const [profileName, setProfileName] = useState("");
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
    const token = getToken();
    if (!token) return;

    let cancelled = false;

    api
      .me()
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          setProfileName(res.user.name || "");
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

  // Load history when range/tab/user changes
  useEffect(() => {
    if (tab !== "history" && tab !== "pdf") return;
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, range, user]);

  // Load profile stats when profile tab opens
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
    try {
      const res =
        authMode === "login"
          ? await api.login({ email: authForm.email, password: authForm.password })
          : await api.register(authForm);

      setToken(res.token);
      setUser(res.user);
      setProfileName(res.user.name || "");
      setAuthOpen(false);
      setAuthForm({ name: "", email: "", password: "" });
      loadHistory();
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

  async function handleUpdateProfile(e) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg("");
    setProfileErr("");
    try {
      const res = await api.updateProfile({ name: profileName });
      if (res.token) setToken(res.token);
      setUser(res.user);
      setProfileName(res.user.name);
      setProfileMsg("Name updated successfully.");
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
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a73e8] text-sm font-semibold text-white">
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
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                    setAuthOpen(true);
                  }}
                  className="rounded-full px-4 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-blue-50"
                >
                  Sign in
                </button>
                <button
                  onClick={() => {
                    setAuthMode("register");
                    setAuthError("");
                    setAuthOpen(true);
                  }}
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
              onClick={() => {
                setAuthMode("register");
                setAuthOpen(true);
              }}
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

        {/* ================= TAB: TRANSLATE / SEARCH ================= */}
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
                    <div className="flex items-center gap-2 text-gray-500">
                      <button
                        type="button"
                        onClick={() => setWord("")}
                        className="rounded-full p-2 hover:bg-gray-100"
                        title="Clear"
                      >
                        ✕
                      </button>
                    </div>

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

        {/* ================= TAB: HISTORY ================= */}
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

        {/* ================= TAB: PDF STUDIO ================= */}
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

        {/* ================= TAB: PROFILE ================= */}
        {tab === "profile" && (
          <div className="mx-auto max-w-4xl space-y-6">
            {!user ? (
              <div className="rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-8 text-center shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1a73e8] text-2xl font-bold text-white">
                  W
                </div>
                <h2 className="mt-4 text-2xl font-bold">Sign in to view your profile</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
                  Create a free account to sync your vocabulary across devices,
                  track your learning statistics, and access your history anywhere.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthOpen(true);
                    }}
                    className="rounded-full border border-[#1a73e8] bg-white px-5 py-2 text-sm font-medium text-[#1a73e8] hover:bg-blue-50"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthOpen(true);
                    }}
                    className="rounded-full bg-[#1a73e8] px-5 py-2 text-sm font-medium text-white hover:bg-[#1557b0]"
                  >
                    Create account
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Profile header card */}
                <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
                  <div className="h-24 bg-gradient-to-r from-[#1a73e8] via-indigo-500 to-purple-600" />
                  <div className="px-6 pb-6">
                    <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
                      <div className="flex items-end gap-4">
                        <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-[#1a73e8] text-3xl font-bold text-white shadow-md">
                          {(user.name || user.email || "U")[0].toUpperCase()}
                        </div>
                        <div className="pb-1">
                          <h2 className="text-2xl font-bold text-gray-900">
                            {user.name}
                          </h2>
                          <p className="text-sm text-gray-500">{user.email}</p>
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
                        <span className="font-medium text-emerald-600">Active</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Stats cards */}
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
                  {/* Update Name */}
                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-semibold">Edit Profile</h3>
                    <p className="text-xs text-gray-500">
                      Update your display name.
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

                  {/* Change Password */}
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

                {/* Recent words */}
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
                      No words saved yet. Search a word from the Search & Translate tab.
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

                {/* Logout button */}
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

      {/* FOOTER */}
      <footer className="border-t border-gray-200 py-4 text-center text-xs text-gray-400">
        WordVault — Smart Vocabulary Builder for BCS & Competitive Exams
      </footer>

      {/* AUTH MODAL */}
      {authOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">
                {authMode === "login" ? "Welcome back" : "Create your account"}
              </h3>
              <button
                onClick={() => setAuthOpen(false)}
                className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex rounded-full bg-gray-100 p-1">
              <button
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
                className={`flex-1 rounded-full py-1.5 text-sm font-medium ${
                  authMode === "login"
                    ? "bg-white shadow text-[#1a73e8]"
                    : "text-gray-600"
                }`}
              >
                Login
              </button>
              <button
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
                className={`flex-1 rounded-full py-1.5 text-sm font-medium ${
                  authMode === "register"
                    ? "bg-white shadow text-[#1a73e8]"
                    : "text-gray-600"
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3">
              {authMode === "register" && (
                <div>
                  <label className="text-xs font-medium text-gray-600">
                    Full name
                  </label>
                  <input
                    required
                    value={authForm.name}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, name: e.target.value })
                    }
                    placeholder="Your name"
                    className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-gray-600">
                  Email
                </label>
                <input
                  required
                  type="email"
                  value={authForm.email}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, email: e.target.value })
                  }
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600">
                  Password
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={authForm.password}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, password: e.target.value })
                  }
                  placeholder="At least 6 characters"
                  className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
                />
              </div>

              {authError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-[#1a73e8] py-2.5 text-sm font-semibold text-white hover:bg-[#1557b0] disabled:opacity-50"
              >
                {authBusy
                  ? "Please wait…"
                  : authMode === "login"
                  ? "Login"
                  : "Create account"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Small reusable UI pieces ---------- */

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
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M4 5h7M7.5 5v2c0 3.5-2 6.5-4 8M5 10c1.5 2 4 4 7 5" />
      <path d="M13 19l4-9 4 9M14.5 16h5" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 3l2.9 6 6.6.9-4.8 4.6 1.1 6.5L12 17.8 6.2 21l1.1-6.5L2.5 9.9 9.1 9 12 3z" />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h2a2 2 0 0 1 0 4H8v-4zM14 13v4M18 13h-2v4M16 15h2" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}