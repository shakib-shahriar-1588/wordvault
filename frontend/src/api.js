const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

export function getSessionId() {
  let id = localStorage.getItem("wv_session_id");
  if (!id) {
    id =
      (crypto.randomUUID && crypto.randomUUID()) ||
      `sess-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("wv_session_id", id);
  }
  return id;
}

export function getToken() {
  return localStorage.getItem("wv_token") || "";
}

export function setToken(token) {
  if (token) localStorage.setItem("wv_token", token);
  else localStorage.removeItem("wv_token");
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem("wv_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (user) localStorage.setItem("wv_user", JSON.stringify(user));
  else localStorage.removeItem("wv_user");
}

export function getRememberedEmail() {
  return localStorage.getItem("wv_remember_email") || "";
}

export function setRememberedEmail(email) {
  if (email) localStorage.setItem("wv_remember_email", email);
  else localStorage.removeItem("wv_remember_email");
}

function authHeaders() {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    "x-session-id": getSessionId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

async function jsonReq(path, opts = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { ...authHeaders(), ...(opts.headers || {}) },
      ...opts
    });
  } catch {
    const err = new Error("Backend unreachable. Is the server running?");
    err.status = 0;
    throw err;
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const err = new Error(data.error || res.statusText);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) =>
    jsonReq("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  login: (payload) =>
    jsonReq("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  me: () => jsonReq("/api/auth/me"),

  updateProfile: (payload) =>
    jsonReq("/api/auth/profile", {
      method: "PUT",
      body: JSON.stringify(payload)
    }),

  changePassword: (payload) =>
    jsonReq("/api/auth/password", {
      method: "PUT",
      body: JSON.stringify(payload)
    }),

  forgotPassword: (email) =>
    jsonReq("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email })
    }),

  resetPassword: (payload) =>
    jsonReq("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  stats: () => jsonReq("/api/auth/stats"),

  search: (word, { sourceLang = "en", targetLang = "bn" } = {}) =>
    jsonReq("/api/words/search", {
      method: "POST",
      body: JSON.stringify({ word, sourceLang, targetLang })
    }),

  list: ({ range = "all", from, to } = {}) => {
    const qs = new URLSearchParams({ range });
    if (range === "custom") {
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
    }
    return jsonReq(`/api/words?${qs.toString()}`);
  },

  remove: (id) => jsonReq(`/api/words/${id}`, { method: "DELETE" }),

  pdf: async ({ ids, range, from, to } = {}) => {
    const res = await fetch(`${BASE}/api/words/pdf`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ ids, range, from, to })
    });
    if (!res.ok) {
      let msg = "PDF generation failed";
      try {
        msg = (await res.json()).error || msg;
      } catch {}
      throw new Error(msg);
    }
    return res.blob();
  }
};