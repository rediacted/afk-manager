import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, RUNNER_URL } from "./config.js?v=0.4.2";

/* ==========================================================================
   AFK Manager — dashboard controller
   The browser is only a control panel. Minecraft connections live in the
   cloud runner (server/), so closing this tab does not drop any session.
   ========================================================================== */

const $ = (id) => document.getElementById(id);
const LOCAL_TOKEN = "local:preview";
const LOCAL_FLAG = "afk.localPreview";
const RUNNER_URL_KEY = "afk.runnerUrl";
const VALID_TABS = ["console", "inventory", "stats", "players", "activity", "settings"];
const DEFAULT_SETTINGS = {
  autoReconnect: true,
  reconnectDelay: 15,
  antiAfk: true,
  antiAfkInterval: 30,
  autoRespawn: true,
  autoEat: false,
  schedule: []
};
const POPULAR_SERVERS = [
  { name: "Hypixel", address: "mc.hypixel.net" },
  { name: "Wynncraft", address: "play.wynncraft.com" },
  { name: "Minehut", address: "minehut.com" },
  { name: "Purple Prison", address: "purpleprison.net" },
  { name: "2b2t", address: "connect.2b2t.org" },
  { name: "PvP Legacy", address: "pvp-legacy.com" }
];

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  play: '<path d="m7 4 13 8-13 8Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  external: '<path d="M15 3h6v6M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/><path d="M2 9a15 15 0 0 1 20 0"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  terminal: '<path d="m4 17 6-5-6-5M12 19h8"/>',
  package: '<path d="m21 8-9-5-9 5v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v9"/>',
  barChart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.3 9.4 4.5 4.5 0 0 0 7 19Z"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 0 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-6.6-3.5L2 13.5a2 2 0 0 1 3.2-2.4L7 13"/>',
  zap: '<path d="M13 2 3 14h8l-1 8 11-13h-8Z"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h5M11 16.5h5"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  gamepad: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><rect x="2" y="6" width="20" height="12" rx="5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8Z"/>',
  utensils: '<path d="M4 3v7a2 2 0 0 0 4 0V3M6 10v11M17 3c-2 0-3 2-3 5s1 4 3 4v9M17 3v6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M12 2v3"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 8.8-8.8M15 8l3 3M18 5l2 2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  circle: '<circle cx="12" cy="12" r="9"/>'
};

function icon(name, size = 16) {
  const body = ICONS[name] || ICONS.circle;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function fmtDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

function fmtAgo(ts) {
  const diff = Math.max(0, Date.now() - (Number(ts) || Date.now()));
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function fmtDateTime(ts) {
  try {
    return new Date(Number(ts)).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function normalizeRunnerUrl(value) {
  let raw = String(value || "").trim();
  if (!raw) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  raw = raw.replace(/\/+$/, "").replace(/\/ws$/i, "").replace(/\/api$/i, "");
  const url = new URL(raw);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Use an http:// or https:// runner URL.");
  return url.origin + url.pathname.replace(/\/+$/, "");
}

function runnerOrigin() {
  if (state.runnerUrl) return state.runnerUrl;
  if (typeof location !== "undefined" && /^https?:$/.test(location.protocol)) return location.origin;
  return "";
}

function typeLabel(type) {
  if (type === "java") return "Java";
  if (type === "bedrock") return "Bedrock";
  return "Offline";
}

function editionLabel(edition) {
  return edition === "bedrock" ? "Bedrock" : "Java";
}

function statusInfo(bot) {
  const s = bot?.state || "offline";
  const map = {
    online: "Online",
    connecting: "Connecting…",
    reconnecting: "Reconnecting…",
    error: "Error",
    offline: "Offline"
  };
  return { state: s, label: map[s] || "Offline" };
}

function botActive(bot) {
  return Boolean(bot && (bot.desiredOnline || ["online", "connecting", "reconnecting"].includes(bot.state)));
}

function accountById(id) {
  return (state.snapshot?.accounts || []).find((a) => a.id === id) || null;
}

function serverById(id) {
  return (state.snapshot?.servers || []).find((s) => s.id === id) || null;
}

function botKey(serverId, accountId) {
  return `${serverId}:${accountId}`;
}

function getBot(serverId, accountId) {
  return state.snapshot?.bots?.[botKey(serverId, accountId)] || null;
}

function serverAddress(server) {
  if (!server) return "";
  return server.port ? `${server.address}:${server.port}` : server.address;
}

function cloneSettings(settings) {
  try {
    return JSON.parse(JSON.stringify(settings || {}));
  } catch {
    return { ...DEFAULT_SETTINGS, schedule: [] };
  }
}

function settingsFor(bot) {
  const source = bot?.settings || {};
  return {
    ...DEFAULT_SETTINGS,
    ...source,
    schedule: Array.isArray(source.schedule) ? source.schedule.map((item) => ({ ...item })) : []
  };
}

/* --------------------------------------------------------------------------
   State
   -------------------------------------------------------------------------- */

function parseRoute() {
  const hash = location.hash || "";
  if (!hash.startsWith("#/")) return { view: "landing" };
  let parts;
  try {
    parts = hash.slice(2).split("/").map((part) => decodeURIComponent(part));
  } catch {
    parts = hash.slice(2).split("/");
  }
  const head = parts[0] || "";
  if (!head || head === "overview") return { view: "overview" };
  if (["accounts", "proxies", "activity", "settings"].includes(head)) return { view: head };
  if (head === "server") {
    return {
      view: "server",
      serverId: parts[1] || "",
      accountId: parts[2] || "",
      tab: VALID_TABS.includes(parts[3]) ? parts[3] : "console"
    };
  }
  return { view: "overview" };
}

const state = {
  supabase: null,
  session: null,
  user: null,
  mode: "supabase",
  runnerUrl: localStorage.getItem(RUNNER_URL_KEY) || RUNNER_URL || "",
  runnerInfo: null,
  ws: null,
  wsReady: false,
  wsStatus: "idle",
  wsError: "",
  wsDesired: false,
  reconnectAttempt: 0,
  reconnectTimer: null,
  healthTimer: null,
  snapshot: null,
  pending: new Map(),
  reqSeq: 0,
  route: parseRoute(),
  sidebarOpen: false,
  collapsedServers: new Set(),
  lastTabs: {},
  modal: null,
  pendingAuthId: null,
  settingsDrafts: {},
  dirtyBots: new Set(),
  proxyTests: {},
  actionBusy: new Set()
};

/* --------------------------------------------------------------------------
   Supabase, runner health and sign-in
   -------------------------------------------------------------------------- */

async function getSupabase() {
  if (state.supabase) return state.supabase;
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  state.supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return state.supabase;
}

async function getAccessToken() {
  if (state.mode === "local") return LOCAL_TOKEN;
  let session = state.session;
  if (state.supabase) {
    const { data } = await state.supabase.auth.getSession();
    if (data?.session) {
      session = data.session;
      state.session = session;
    }
  }
  if (!session?.access_token) throw new Error("Sign in again to reach the runner.");
  return session.access_token;
}

async function refreshRunnerHealth({ silent = false } = {}) {
  const previous = state.runnerInfo;
  if (!silent || !previous) {
    state.runnerInfo = { ...(previous || {}), checking: true, online: previous?.online || false };
  }
  const base = state.runnerUrl;
  let info;
  if (!base && !/^https?:$/.test(location.protocol)) {
    info = {
      online: false,
      checking: false,
      error: "Open this dashboard from your runner URL, or paste your deployed runner URL below.",
      checkedAt: Date.now()
    };
    state.runnerInfo = info;
    return info;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${base}/api/health`, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data || data.ok !== true || data.service !== "afk-manager-runner") {
      throw new Error("That URL does not answer like an AFK Manager runner.");
    }
    info = { ...data, online: true, checking: false, checkedAt: Date.now() };
  } catch (error) {
    const origin = base || location.origin;
    const detail = error?.name === "AbortError" ? "The runner did not answer in time." : "The runner is not reachable.";
    info = {
      online: false,
      checking: false,
      error: base
        ? `Could not reach ${origin}. ${detail} Check the URL and that the runner is awake.`
        : `${origin} does not serve an AFK Manager runner yet. Start it with npm start, or paste your deployed runner URL.`,
      checkedAt: Date.now()
    };
  } finally {
    clearTimeout(timer);
  }
  state.runnerInfo = info;
  return info;
}

function openAuthModal(mode = "signin") {
  state.modal = {
    type: "auth",
    mode: mode === "signup" ? "signup" : "signin",
    email: "",
    busy: false,
    error: "",
    message: null
  };
  state.pendingAuthId = null;
  renderModal();
  refreshRunnerHealth({ silent: true }).then(() => {
    if (state.modal?.type === "auth") renderModal();
  });
  setTimeout(() => {
    const input = document.querySelector("#authForm input[name='email']");
    if (input) input.focus();
  }, 60);
}

function setAuthMessage(text, kind = "success") {
  if (!state.modal || state.modal.type !== "auth") return;
  state.modal.message = text ? { text, kind } : null;
  renderModal();
}

async function submitAuthForm(form) {
  const modal = state.modal;
  if (!modal || modal.type !== "auth") return;
  const email = String(form.email?.value || "").trim();
  const password = String(form.password?.value || "");
  modal.email = email;
  modal.error = "";
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    modal.error = "Enter a valid email address.";
    renderModal();
    return;
  }
  if (password.length < 6) {
    modal.error = "Password must be at least 6 characters.";
    renderModal();
    return;
  }
  modal.busy = true;
  modal.message = null;
  renderModal();
  try {
    const supabase = await getSupabase();
    if (modal.mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: location.origin + location.pathname }
      });
      if (error) throw error;
      if (data?.session) {
        handleSignedIn(data.session);
        return;
      }
      modal.busy = false;
      modal.message = {
        text: "Account created. Check your email to confirm it, then come back and sign in.",
        kind: "success"
      };
      modal.mode = "signin";
      renderModal();
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data?.session) throw new Error("Sign-in did not return a session. Try again.");
    handleSignedIn(data.session);
  } catch (error) {
    if (state.modal?.type !== "auth") return;
    modal.busy = false;
    modal.error = friendlyAuthError(error);
    renderModal();
  }
}

function friendlyAuthError(error) {
  const message = String(error?.message || error || "Sign-in failed.");
  if (/invalid login credentials/i.test(message)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(message)) return "Confirm your email first. Check your inbox for the confirmation link.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Wait a moment and try again.";
  if (/fetch|network/i.test(message)) return "Could not reach the sign-in service. Check your connection.";
  return message;
}

function handleSignedIn(session) {
  state.mode = "supabase";
  state.session = session;
  state.user = session.user;
  try { localStorage.removeItem(LOCAL_FLAG); } catch {}
  enterApp();
}

function startLocalPreview() {
  const info = state.runnerInfo;
  if (!info?.online) {
    toast("The cloud runner is not reachable yet. Start it or set the runner URL first.", "error");
    return;
  }
  if (!info.localAuth) {
    toast("Local preview is disabled on this runner. Sign in with email instead.", "error");
    return;
  }
  state.mode = "local";
  state.session = null;
  state.user = { id: "local:preview", email: "Local preview" };
  try { localStorage.setItem(LOCAL_FLAG, "1"); } catch {}
  enterApp();
}

function switchAccount(authMode) {
  if (!state.modal || state.modal.type !== "auth") return;
  state.modal.mode = authMode === "signup" ? "signup" : "signin";
  state.modal.error = "";
  state.modal.message = null;
  renderModal();
}

/* --------------------------------------------------------------------------
   Shell transitions
   -------------------------------------------------------------------------- */

function showLanding() {
  $("publicApp")?.classList.remove("hidden");
  $("app")?.classList.add("hidden");
  $("app")?.classList.remove("sidebar-open");
  state.sidebarOpen = false;
  document.title = "AFK Manager — Minecraft AFK client, 24/7 in the cloud";
}

function enterApp() {
  state.modal = null;
  state.pendingAuthId = null;
  state.pendingAuthId = null;
  renderModal();
  $("publicApp")?.classList.add("hidden");
  $("app")?.classList.remove("hidden");
  state.route = parseRoute();
  if (state.route.view === "landing") {
    state.route = { view: "overview" };
    try { history.replaceState(null, "", "#/overview"); } catch {}
  }
  state.sidebarOpen = false;
  $("app")?.classList.remove("sidebar-open");
  renderApp();
  startRunnerSession();
}

function startRunnerSession() {
  state.wsDesired = true;
  state.snapshot = null;
  state.wsStatus = "idle";
  state.wsError = "";
  state.reconnectAttempt = 0;
  clearTimeout(state.reconnectTimer);
  clearTimeout(state.healthTimer);
  renderApp();
  refreshRunnerHealth().then(async (info) => {
    if (!state.user) return;
    if (info.online) {
      connectRunner();
    } else {
      state.wsStatus = "offline";
      state.runnerInfo = info;
      renderApp();
      scheduleHealthRetry();
    }
  });
}

function retryRunnerConnection() {
  if (!state.user) return;
  clearTimeout(state.reconnectTimer);
  clearTimeout(state.healthTimer);
  state.reconnectTimer = null;
  state.healthTimer = null;
  state.wsError = "";
  const hadSnapshot = Boolean(state.snapshot);
  state.wsStatus = hadSnapshot ? "reconnecting" : "connecting";
  state.runnerInfo = { ...(state.runnerInfo || {}), checking: true };
  renderApp();
  refreshRunnerHealth({ silent: true }).then((info) => {
    if (!state.user) return;
    if (info.online) {
      connectRunner();
    } else {
      state.wsStatus = hadSnapshot ? "reconnecting" : "offline";
      renderApp();
      scheduleReconnect(hadSnapshot);
    }
  });
}

function scheduleHealthRetry() {
  clearTimeout(state.healthTimer);
  state.healthTimer = setTimeout(async () => {
    if (!state.user || state.snapshot) return;
    const info = await refreshRunnerHealth({ silent: true });
    if (!state.user) return;
    if (info.online) {
      connectRunner();
    } else {
      if (state.wsStatus !== "offline") {
        state.wsStatus = "offline";
        renderApp();
      }
      scheduleHealthRetry();
    }
  }, 6000);
}

async function signOut() {
  const keepRunning = countOnline() > 0;
  state.wsDesired = false;
  clearTimeout(state.reconnectTimer);
  clearTimeout(state.healthTimer);
  state.reconnectTimer = null;
  state.healthTimer = null;
  detachSocket();
  const mode = state.mode;
  state.user = null;
  state.session = null;
  state.snapshot = null;
  state.runnerUrl = localStorage.getItem(RUNNER_URL_KEY) || RUNNER_URL || "";
  state.reconnectAttempt = 0;
  state.wsStatus = "idle";
  state.modal = null;
  state.pendingAuthId = null;
  state.settingsDrafts = {};
  state.dirtyBots = new Set();
  state.pending.clear();
  try { localStorage.removeItem(LOCAL_FLAG); } catch {}
  if (mode === "supabase" && state.supabase) {
    try { await state.supabase.auth.signOut(); } catch {}
  }
  renderModal();
  try { history.replaceState(null, "", location.pathname + location.search); } catch {}
  showLanding();
  toast(keepRunning ? "Signed out. Your bots keep running in the cloud." : "Signed out.", "info");
}

/* --------------------------------------------------------------------------
   WebSocket connection and protocol
   -------------------------------------------------------------------------- */

function detachSocket() {
  const ws = state.ws;
  state.ws = null;
  state.wsReady = false;
  if (ws) {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
    try { ws.close(); } catch {}
  }
}

function wsEndpoint() {
  const base = state.runnerUrl || (/^https?:$/.test(location.protocol) ? location.origin : "");
  if (!base) return "";
  return base.replace(/^http/i, "ws").replace(/\/+$/, "") + "/ws";
}

async function connectRunner() {
  if (!state.user || !state.wsDesired) return;
  clearTimeout(state.reconnectTimer);
  clearTimeout(state.healthTimer);
  state.reconnectTimer = null;
  state.healthTimer = null;
  detachSocket();
  state.wsError = "";
  if (!state.snapshot) state.wsStatus = "connecting";
  else if (state.wsStatus !== "connected") state.wsStatus = "reconnecting";
  updateChromeOnly();

  let token;
  try {
    token = await getAccessToken();
  } catch (error) {
    state.wsStatus = "auth-error";
    state.wsError = "Your sign-in could not be read. Sign in again.";
    renderApp();
    return;
  }
  if (!state.user || !state.wsDesired) return;
  const endpoint = wsEndpoint();
  if (!endpoint) {
    state.wsStatus = "offline";
    renderApp();
    return;
  }
  let ws;
  try {
    ws = new WebSocket(endpoint);
  } catch {
    handleSocketDown();
    return;
  }
  state.ws = ws;
  state.wsReady = false;

  ws.onopen = () => {
    if (state.ws !== ws) return;
    try {
      ws.send(JSON.stringify({ type: "auth", token }));
    } catch {
      handleSocketDown();
    }
  };
  ws.onmessage = (event) => {
    if (state.ws !== ws) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    handleServerMessage(msg, ws);
  };
  ws.onerror = () => {};
  ws.onclose = () => {
    if (state.ws !== ws) return;
    state.ws = null;
    state.wsReady = false;
    rejectPending("Connection to the cloud runner closed.");
    if (!state.user || !state.wsDesired) return;
    handleSocketDown();
  };
}

function handleSocketDown() {
  if (!state.user || !state.wsDesired) return;
  state.wsReady = false;
  state.wsStatus = state.snapshot ? "reconnecting" : "reconnecting";
  renderStatus();
  scheduleReconnect(Boolean(state.snapshot));
}

function scheduleReconnect(hadSnapshot = Boolean(state.snapshot)) {
  if (!state.user || !state.wsDesired) return;
  clearTimeout(state.reconnectTimer);
  state.reconnectAttempt += 1;
  const delay = Math.min(10000, Math.round(900 * Math.pow(1.6, Math.min(state.reconnectAttempt - 1, 8))));
  state.reconnectTimer = setTimeout(async () => {
    state.reconnectTimer = null;
    if (!state.user || !state.wsDesired) return;
    const info = await refreshRunnerHealth({ silent: true });
    if (!state.user || !state.wsDesired) return;
    if (info.online) {
      connectRunner();
      return;
    }
    if (state.snapshot) {
      state.wsStatus = "reconnecting";
      renderStatus();
      scheduleReconnect(true);
    } else {
      state.wsStatus = "offline";
      renderApp();
      scheduleHealthRetry();
    }
  }, delay);
}

function handleServerMessage(msg, ws) {
  switch (msg.type) {
    case "hello":
      state.wsReady = true;
      state.reconnectAttempt = 0;
      break;
    case "snapshot":
      state.wsReady = true;
      state.wsStatus = "connected";
      state.wsError = "";
      state.reconnectAttempt = 0;
      handleSnapshot(msg.state || {});
      break;
    case "bot:update":
      handleBotUpdate(msg.bots || {});
      break;
    case "chat":
      handleChatEvent(msg);
      break;
    case "activity":
      handleActivityEvent(msg.entry);
      break;
    case "response": {
      const pending = state.pending.get(msg.reqId);
      if (!pending) return;
      state.pending.delete(msg.reqId);
      clearTimeout(pending.timer);
      if (msg.ok) pending.resolve(msg.data);
      else pending.reject(new Error(msg.error || "The runner rejected that request."));
      break;
    }
    case "auth:error": {
      const message = msg.error || "The runner rejected this sign-in.";
      state.wsError = message;
      state.wsStatus = "auth-error";
      state.wsReady = false;
      rejectPending(message);
      const socket = state.ws;
      state.ws = null;
      if (socket) {
        socket.onclose = null;
        socket.onmessage = null;
        try { socket.close(); } catch {}
      }
      renderApp();
      break;
    }
    case "error":
      toast(msg.error || "The runner reported an error.", "error");
      break;
    default:
      break;
  }
}

function rejectPending(message) {
  for (const [, pending] of state.pending) {
    clearTimeout(pending.timer);
    pending.reject(new Error(message));
  }
  state.pending.clear();
}

function request(type, payload = {}, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const ws = state.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      reject(new Error("The cloud runner is not connected. Check your connection and try again."));
      return;
    }
    const reqId = `req_${++state.reqSeq}`;
    const timer = setTimeout(() => {
      state.pending.delete(reqId);
      reject(new Error("The runner did not answer in time. Try again."));
    }, timeoutMs);
    state.pending.set(reqId, { resolve, reject, timer });
    try {
      ws.send(JSON.stringify({ type, reqId, ...payload }));
    } catch {
      state.pending.delete(reqId);
      clearTimeout(timer);
      reject(new Error("Could not send the request to the runner."));
    }
  });
}

async function withBusy(el, fn) {
  if (el) {
    if (el.classList.contains("loading") || el.disabled) return;
    el.classList.add("loading");
  }
  try {
    await fn();
  } catch (error) {
    toast(error?.message || "Something went wrong. Try again.", "error");
  } finally {
    if (el && el.isConnected) el.classList.remove("loading");
  }
}

/* --------------------------------------------------------------------------
   Snapshot and live events
   -------------------------------------------------------------------------- */

function countOnline() {
  return Object.values(state.snapshot?.bots || {}).filter((bot) => bot.state === "online").length;
}

function countActiveConnections() {
  return Object.values(state.snapshot?.bots || {}).filter((bot) => botActive(bot)).length;
}

function handleSnapshot(next) {
  const previous = state.snapshot;
  const prevPending = previous?.pendingAuths || [];
  const prevAccountCount = previous?.accounts?.length || 0;
  state.snapshot = next;
  for (const bot of Object.values(next.bots || {})) {
    if (!Array.isArray(bot.chat)) bot.chat = [];
    if (!Array.isArray(bot.activity)) bot.activity = [];
    if (!Array.isArray(bot.players)) bot.players = [];
    if (!Array.isArray(bot.inventory)) bot.inventory = [];
  }
  for (const id of Object.keys(state.settingsDrafts)) {
    if (!next.bots?.[id]) {
      delete state.settingsDrafts[id];
      state.dirtyBots.delete(id);
    }
  }

  let closeAddModal = false;
  if (state.modal?.type === "add-account" && state.pendingAuthId) {
    const pendingId = state.pendingAuthId;
    const nextIds = new Set((next.pendingAuths || []).map((item) => item.id));
    if (!nextIds.has(pendingId)) {
      const gone = prevPending.find((item) => item.id === pendingId);
      const wasRelink = Boolean(state.modal.relinkAccountId);
      const linked = wasRelink
        ? next.accounts.some((account) => account.id === state.modal.relinkAccountId)
        : next.accounts.length > prevAccountCount;
      state.pendingAuthId = null;
      if (linked) {
        const target = state.modal.assignServerId ? serverById(state.modal.assignServerId) : null;
        closeAddModal = true;
        toast(
          wasRelink
            ? "Microsoft sign-in refreshed."
            : `Microsoft account linked${target ? ` and added to ${target.name}` : ""}.`,
          "success"
        );
      } else {
        state.modal.error = gone?.error || "Microsoft sign-in did not finish. Get a new code and try again.";
        state.modal.step = "choose";
      }
    }
  }

  renderApp();
  if (closeAddModal) closeModal(true);
  else if (state.modal?.type === "add-account") renderModal();
}

function handleBotUpdate(nextBots) {
  if (!state.snapshot) return;
  const previous = state.snapshot.bots || {};
  const merged = {};
  for (const [id, runtime] of Object.entries(nextBots)) {
    const old = previous[id];
    merged[id] = {
      ...runtime,
      chat: Array.isArray(runtime.chat) ? runtime.chat : old?.chat || [],
      activity: Array.isArray(runtime.activity) ? runtime.activity : old?.activity || []
    };
  }
  state.snapshot.bots = merged;
  renderSidebar();
  renderTopbar();
  refreshLiveView();
}

function handleChatEvent(msg) {
  const bot = state.snapshot?.bots?.[msg.botId];
  if (bot) {
    if (!Array.isArray(bot.chat)) bot.chat = [];
    bot.chat.push(msg.entry);
    if (bot.chat.length > 80) bot.chat.splice(0, bot.chat.length - 80);
  }
  const route = state.route;
  if (route.view === "server" && route.tab === "console" && botKey(route.serverId, route.accountId) === msg.botId) {
    const log = $("chatLog");
    if (log) {
      const welcome = log.querySelector(".chat-welcome");
      if (welcome) welcome.closest(".chat-line")?.remove();
      log.insertAdjacentHTML("beforeend", chatLineHtml(msg.entry));
      log.scrollTop = log.scrollHeight;
    }
  }
}

function handleActivityEvent(entry) {
  if (!entry || !state.snapshot) return;
  state.snapshot.activity = [entry, ...(state.snapshot.activity || [])].slice(0, 160);
  if (entry.botId && state.snapshot.bots?.[entry.botId]) {
    const bot = state.snapshot.bots[entry.botId];
    bot.activity = [entry, ...(bot.activity || [])].slice(0, 30);
  }
  const route = state.route;
  if (route.view === "activity") {
    renderView();
  } else if (route.view === "server" && route.tab === "activity") {
    const pane = $("livePane");
    const server = serverById(route.serverId);
    const account = accountById(route.accountId);
    const bot = getBot(route.serverId, route.accountId);
    if (pane && server && account && bot) pane.innerHTML = tabPaneHtml(route, server, account, bot);
  }
}

/* --------------------------------------------------------------------------
   Toasts
   -------------------------------------------------------------------------- */

function toast(message, kind = "info") {
  const root = $("toastRoot");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  const iconName = kind === "success" ? "check" : kind === "error" ? "alert" : "info";
  el.innerHTML = `${icon(iconName, 16)}<span>${esc(message)}</span>`;
  root.appendChild(el);
  while (root.children.length > 4) root.firstElementChild?.remove();
  setTimeout(() => {
    el.classList.add("leaving");
    setTimeout(() => el.remove(), 260);
  }, kind === "error" ? 5600 : 3800);
}

/* --------------------------------------------------------------------------
   App chrome: sidebar and topbar
   -------------------------------------------------------------------------- */

function syncSidebarClass() {
  $("app")?.classList.toggle("sidebar-open", Boolean(state.sidebarOpen));
}

function brandMarkSvg() {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="url(#brandGrad)"/><path d="M16 6.5 24.5 11v10L16 25.5 7.5 21V11L16 6.5Z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M7.8 11.2 16 15.7l8.2-4.5M16 15.7v9.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}

function accountInitial(name) {
  return esc(String(name || "?").trim().charAt(0).toUpperCase() || "?");
}

function sidebarRunnerState() {
  const status = state.wsStatus;
  const online = countOnline();
  if (status === "connected") {
    return {
      cls: "is-online",
      title: "Cloud runner online",
      sub: `${online} ${online === 1 ? "bot" : "bots"} online · v${state.snapshot?.runner?.version || state.runnerInfo?.version || "?"}`
    };
  }
  if (status === "connecting") return { cls: "is-warn", title: "Connecting to runner…", sub: "Contacting the cloud runner" };
  if (status === "reconnecting") return { cls: "is-warn", title: "Reconnecting to runner…", sub: "Bots stay online in the cloud" };
  if (status === "auth-error") return { cls: "is-error", title: "Sign-in rejected", sub: "Runner could not verify login" };
  if (status === "offline") return { cls: "is-error", title: "Runner offline", sub: "Check the runner URL and retry" };
  return { cls: "is-warn", title: "Not connected", sub: "Waiting for the cloud runner" };
}

function renderSidebar() {
  const sidebar = $("sidebar");
  if (!sidebar) return;
  const snap = state.snapshot;
  const servers = snap?.servers || [];
  const accounts = snap?.accounts || [];
  const proxies = snap?.proxies || [];
  const bots = snap?.bots || {};
  const view = state.route.view;
  const runner = sidebarRunnerState();
  const user = state.user || {};
  const onlineServerCount = servers.filter((server) => (server.accountIds || []).some((id) => bots[botKey(server.id, id)]?.state === "online")).length;

  const foldersHtml = servers.length
    ? servers.map((server) => {
        const ids = server.accountIds || [];
        const onlineCount = ids.filter((id) => bots[botKey(server.id, id)]?.state === "online").length;
        const collapsed = state.collapsedServers.has(server.id);
        const isActive = view === "server" && state.route.serverId === server.id;
        const firstAccount = ids[0] || "";
        const folderHref = firstAccount
          ? `#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(firstAccount)}/console`
          : `#/server/${encodeURIComponent(server.id)}`;
        const children = ids
          .map((accountId) => {
            const account = accounts.find((item) => item.id === accountId);
            if (!account) return "";
            const key = botKey(server.id, accountId);
            const bot = bots[key];
            const st = statusInfo(bot);
            const tab = state.lastTabs[key] || "console";
            const active = view === "server" && state.route.serverId === server.id && state.route.accountId === accountId;
            return `<a class="bot-link ${active ? "active" : ""}" href="#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(accountId)}/${tab}"><i class="status-dot ${st.state}"></i><span class="bot-link-name">${esc(account.name)}</span><span class="bot-link-state">${st.label}</span></a>`;
          })
          .join("");
        const childrenHtml = ids.length
          ? children
          : `<button class="folder-empty" type="button" data-action="open-add-account" data-server-id="${esc(server.id)}">+ Add an account to this folder</button>`;
        return `<div class="folder-group ${isActive ? "is-active" : ""}">
          <div class="folder-row">
            <button class="folder-toggle" type="button" data-action="toggle-folder" data-server-id="${esc(server.id)}" aria-label="${collapsed ? "Expand" : "Collapse"} ${esc(server.name)}">${icon(collapsed ? "chevronRight" : "chevronDown", 13)}</button>
            <a class="folder-link" href="${folderHref}">${icon("folder", 14)}<span class="folder-name">${esc(server.name)}</span><span class="folder-count ${onlineCount > 0 ? "has-online" : ""}">${onlineCount}/${ids.length}</span></a>
          </div>
          ${collapsed ? "" : `<div class="folder-children">${childrenHtml}</div>`}
        </div>`;
      }).join("")
    : `<div class="tree-empty"><span>No server folders yet. Add one to group your accounts and connect them together.</span><button type="button" data-action="open-add-server">+ Add your first server</button></div>`;

  sidebar.innerHTML = `
    <div class="side-top">
      <a class="side-brand" href="#/overview">
        <span class="brand-mark" aria-hidden="true">${brandMarkSvg()}</span>
        <span class="side-brand-text"><strong>AFK <b>Manager</b></strong><small>CLOUD CLIENT</small></span>
      </a>
      <button class="icon-btn mobile-only" type="button" data-action="close-sidebar" aria-label="Close navigation">${icon("x", 18)}</button>
    </div>
    <div class="side-actions">
      <button class="btn btn-primary btn-block" type="button" data-action="open-add-server">${icon("plus", 15)} New server</button>
      <button class="btn btn-ghost btn-block" type="button" data-action="open-add-account">${icon("user", 15)} Add account</button>
    </div>
    <nav class="side-nav" aria-label="Main">
      <a class="side-link ${view === "overview" ? "active" : ""}" href="#/overview">${icon("dashboard", 16)}<span>Overview</span></a>
      <a class="side-link ${view === "accounts" ? "active" : ""}" href="#/accounts">${icon("users", 16)}<span>Accounts</span><span class="side-badge">${accounts.length}</span></a>
      <a class="side-link ${view === "proxies" ? "active" : ""}" href="#/proxies">${icon("globe", 16)}<span>Proxies</span><span class="side-badge">${proxies.length}</span></a>
      <a class="side-link ${view === "activity" ? "active" : ""}" href="#/activity">${icon("activity", 16)}<span>Activity</span></a>
    </nav>
    <div class="side-label"><span>Server folders</span><span>${servers.length} ${servers.length === 1 ? "folder" : "folders"}</span></div>
    <div class="server-tree">${foldersHtml}</div>
    <div class="side-nav side-nav-secondary">
      <a class="side-link ${view === "settings" ? "active" : ""}" href="#/settings">${icon("settings", 16)}<span>Settings</span></a>
    </div>
    <div class="side-bottom">
      <div class="runner-card ${runner.cls}">
        <span class="runner-dot"></span>
        <div><strong>${esc(runner.title)}</strong><small>${esc(runner.sub)}</small></div>
        <button class="runner-retry" type="button" data-action="reconnect-runner" title="Check runner connection" aria-label="Check runner connection">${icon("refresh", 13)}</button>
      </div>
      <div class="user-card">
        <span class="avatar">${accountInitial(user.email || user.id || "U")}</span>
        <div class="user-meta"><strong>${esc(user.email || "Signed in")}</strong><small>${state.mode === "local" ? "Local preview mode" : "Supabase account"}</small></div>
        <button class="icon-btn" type="button" data-action="sign-out" title="Sign out" aria-label="Sign out">${icon("logout", 15)}</button>
      </div>
    </div>`;
}

function topbarInfo() {
  const route = state.route;
  const snap = state.snapshot;
  if (route.view === "overview") return { title: "Overview", sub: "Your cloud sessions at a glance" };
  if (route.view === "accounts") return { title: "Accounts", sub: "Minecraft accounts linked to your runner" };
  if (route.view === "proxies") return { title: "Proxies", sub: "SOCKS5 routes for Java connections" };
  if (route.view === "activity") return { title: "Activity", sub: "Events from your cloud runner" };
  if (route.view === "settings") return { title: "Settings", sub: "Runner, login and limits" };
  if (route.view === "server") {
    const server = serverById(route.serverId);
    if (!server) return { title: "Server", sub: "Folder not found" };
    const account = accountById(route.accountId) || accountById((server.accountIds || [])[0]);
    return {
      title: account ? `${server.name} / ${account.name}` : server.name,
      sub: snap ? `${serverAddress(server)} · ${editionLabel(server.edition)}` : serverAddress(server)
    };
  }
  return { title: "AFK Manager", sub: "Cloud dashboard" };
}

function wsPillInfo() {
  switch (state.wsStatus) {
    case "connected": return { cls: "is-connected", label: "Cloud connected" };
    case "connecting": return { cls: "is-connecting", label: "Connecting…" };
    case "reconnecting": return { cls: "is-reconnecting", label: "Reconnecting…" };
    case "auth-error": return { cls: "is-error", label: "Sign-in rejected" };
    case "offline": return { cls: "is-offline", label: "Runner offline" };
    default: return { cls: "", label: "Idle" };
  }
}

function renderTopbar() {
  const bar = $("topbar");
  if (!bar) return;
  const info = topbarInfo();
  const pill = wsPillInfo();
  const limit = state.snapshot?.runner?.limits?.maxConnections ?? state.runnerInfo?.limits?.maxConnections ?? 8;
  const online = countOnline();
  document.title = `${info.title} — AFK Manager`;
  bar.innerHTML = `
    <div class="topbar-left">
      <button class="icon-btn mobile-only" type="button" data-action="open-sidebar" aria-label="Open navigation">${icon("menu", 19)}</button>
      <div class="topbar-title"><span class="topbar-crumb">${esc(info.title)}</span><span class="topbar-sub">${esc(info.sub)}</span></div>
    </div>
    <div class="topbar-right">
      <span class="pill pill-cloud ${pill.cls}"><i class="dot"></i>${pill.label}</span>
      <span class="pill pill-connections"><b>${online}</b>/${limit} online</span>
      <button class="btn btn-primary btn-sm" type="button" data-action="open-add-server">${icon("plus", 14)} New server</button>
    </div>`;
}

/* --------------------------------------------------------------------------
   View rendering: overview and server folder
   -------------------------------------------------------------------------- */

function renderApp() {
  if (!state.user) return;
  syncSidebarClass();
  renderSidebar();
  renderTopbar();
  renderView();
}

function updateChromeOnly() {
  if (!state.user) return;
  syncSidebarClass();
  renderSidebar();
  renderTopbar();
  if (state.snapshot) updateBannerOnly();
}

function renderStatus() {
  if (!state.user) return;
  updateChromeOnly();
  if (!state.snapshot) renderView();
}

function updateBannerOnly() {
  const slot = $("runnerBannerSlot");
  if (slot) slot.innerHTML = runnerBannerHtml();
}

function runnerBannerHtml() {
  if (!state.snapshot) return "";
  if (state.wsStatus === "connected" || state.wsStatus === "idle") return "";
  if (state.wsStatus === "reconnecting" || state.wsStatus === "connecting") {
    return `<div class="runner-banner">${icon("refresh", 15)}<span>Live connection to the runner was interrupted. Showing the last known state — your bots keep running in the cloud. Reconnecting…</span><button class="link-btn" type="button" data-action="reconnect-runner">Retry now</button></div>`;
  }
  if (state.wsStatus === "auth-error") {
    return `<div class="runner-banner error">${icon("alert", 15)}<span>${esc(state.wsError || "The runner rejected this sign-in.")}</span><button class="link-btn" type="button" data-action="reconnect-runner">Retry</button></div>`;
  }
  return `<div class="runner-banner error">${icon("alert", 15)}<span>The cloud runner is offline from this browser. Showing the last known state; bots on the runner keep running.</span><button class="link-btn" type="button" data-action="reconnect-runner">Reconnect</button></div>`;
}

function runnerUrlFormHtml(buttonLabel = "Connect runner") {
  return `<form class="runner-url-form" data-form="runner-url">
    <input type="text" name="runnerUrl" value="${esc(state.runnerUrl)}" placeholder="https://your-runner.onrender.com" autocomplete="off" spellcheck="false" aria-label="Cloud runner URL">
    <button class="btn btn-primary" type="submit">${esc(buttonLabel)}</button>
  </form>`;
}

function setupStepsHtml() {
  return `<div class="setup-steps">
    <div class="setup-step"><b>1 · Get the runner</b><span>Run the <code>server/</code> folder from this project on any always-on Node.js host.</span></div>
    <div class="setup-step"><b>2 · Start it</b><span><code>npm install</code> and <code>npm start</code>. One port serves this dashboard and the bot runner.</span></div>
    <div class="setup-step"><b>3 · Connect</b><span>Paste the runner URL above. It is saved only in this browser.</span></div>
  </div>`;
}

function viewLoadingOrSetup() {
  const info = state.runnerInfo;
  if (state.wsStatus === "auth-error") {
    return `<div class="runner-setup-wrap"><div class="runner-setup-card">
      <div class="runner-setup-art">${icon("lock", 28)}</div>
      <p class="eyebrow">SIGN-IN REJECTED</p>
      <h1>The runner rejected this sign-in</h1>
      <p>${esc(state.wsError || "The runner could not verify your session.")} If you changed the runner URL or signed in on another device, reconnect to try again.</p>
      <div class="inline-actions" style="justify-content:center">
        <button class="btn btn-primary" type="button" data-action="reconnect-runner">${icon("refresh", 15)} Retry connection</button>
        <button class="btn btn-ghost" type="button" data-action="sign-out">Sign out</button>
      </div>
    </div></div>`;
  }
  if (!info || info.checking || state.wsStatus === "connecting" || state.wsStatus === "idle") {
    const text = state.wsStatus === "reconnecting" ? "Reconnecting to your cloud runner…" : "Looking for your cloud runner…";
    return `<div class="runner-setup-wrap"><div class="runner-setup-card">
      <div class="runner-loader"><span class="spinner lg"></span><p>${text}</p><p class="waiting-note">Restoring your servers, accounts and live sessions.</p></div>
    </div></div>`;
  }
  if (info.online && state.wsStatus === "reconnecting") {
    return `<div class="runner-setup-wrap"><div class="runner-setup-card">
      <div class="runner-loader"><span class="spinner lg"></span><p>Reconnecting to your cloud runner…</p><p class="waiting-note">Your bots keep running in the cloud while the dashboard reconnects.</p></div>
    </div></div>`;
  }
  return `<div class="runner-setup-wrap"><div class="runner-setup-card">
    <div class="runner-setup-art">${icon("cloud", 28)}</div>
    <p class="eyebrow">CLOUD RUNNER</p>
    <h1>Connect your cloud runner</h1>
    <p>This dashboard is only the control panel. To connect bots — and keep them online after you close the tab — it needs the AFK Manager runner. Deploy the <code>server/</code> folder on an always-on host, or start it locally with <code>npm start</code>.</p>
    ${runnerUrlFormHtml("Connect runner")}
    ${setupStepsHtml()}
    <div class="inline-actions" style="justify-content:center">
      <button class="btn btn-ghost btn-sm" type="button" data-action="reconnect-runner">${icon("refresh", 14)} Check again</button>
      <button class="btn btn-ghost btn-sm" type="button" data-action="sign-out">Sign out</button>
    </div>
    <p class="waiting-note" style="margin-top:14px">${esc(info.error || "Start the runner or paste its public URL above.")}</p>
  </div></div>`;
}

function renderView() {
  const root = $("viewRoot");
  if (!root) return;
  if (!state.snapshot) {
    root.innerHTML = `<div class="view-inner">${viewLoadingOrSetup()}</div>`;
    return;
  }
  let body = "";
  switch (state.route.view) {
    case "server": body = renderServerView(); break;
    case "accounts": body = renderAccountsView(); break;
    case "proxies": body = renderProxiesView(); break;
    case "activity": body = renderActivityView(); break;
    case "settings": body = renderSettingsView(); break;
    default: body = renderOverviewView(); break;
  }
  root.innerHTML = `<div class="view-inner"><div id="runnerBannerSlot">${runnerBannerHtml()}</div>${body}</div>`;
  if (state.route.view === "server" && state.route.tab === "console") {
    const log = $("chatLog");
    if (log) log.scrollTop = log.scrollHeight;
  }
}

function statCardHtml({ label, value, iconName, bottom, meter = null, accent = false }) {
  return `<div class="stat-card ${accent ? "accent" : ""}">
    <div class="stat-top"><span>${esc(label)}</span><span class="stat-icon">${icon(iconName, 14)}</span></div>
    <strong>${esc(value)}</strong>
    <div class="stat-bottom">${bottom}</div>
    ${meter == null ? "" : `<div class="meter"><i style="width:${Math.max(0, Math.min(100, Math.round(meter * 100)))}%"></i></div>`}
  </div>`;
}

function renderOverviewView() {
  const snap = state.snapshot;
  const accounts = snap.accounts || [];
  const servers = snap.servers || [];
  const bots = Object.values(snap.bots || {});
  const limit = snap.runner?.limits?.maxConnections || 8;
  const online = bots.filter((bot) => bot.state === "online").length;
  const active = countActiveConnections();
  const onlineServers = servers.filter((server) => (server.accountIds || []).some((id) => snap.bots[botKey(server.id, id)]?.state === "online")).length;
  const javaCount = accounts.filter((a) => a.type === "java").length;
  const bedrockCount = accounts.filter((a) => a.type === "bedrock").length;
  const offlineCount = accounts.filter((a) => a.type === "offline").length;

  const stats = `<div class="stat-grid">
    ${statCardHtml({
      label: "ONLINE BOTS",
      value: String(online),
      iconName: "wifi",
      accent: true,
      bottom: `<i class="dot ${online > 0 ? "green" : ""}"></i><span>${active} active of ${bots.length} configured</span>`,
      meter: limit ? online / limit : 0
    })}
    ${statCardHtml({
      label: "ACCOUNTS",
      value: String(accounts.length),
      iconName: "users",
      bottom: `<span>${javaCount} Java · ${bedrockCount} Bedrock · ${offlineCount} offline</span>`
    })}
    ${statCardHtml({
      label: "SERVER FOLDERS",
      value: String(servers.length),
      iconName: "folder",
      bottom: `<i class="dot ${onlineServers > 0 ? "green" : ""}"></i><span>${onlineServers} with bots online</span>`
    })}
    ${statCardHtml({
      label: "CONNECTION SLOTS",
      value: `${active}/${limit}`,
      iconName: "zap",
      bottom: `<span>${Math.max(0, limit - active)} ${limit - active === 1 ? "slot" : "slots"} free on this runner</span>`,
      meter: limit ? active / limit : 0
    })}
  </div>`;

  const cloudStrip = `<div class="cloud-strip">
    <span class="cloud-strip-icon">${icon("cloud", 19)}</span>
    <div class="cloud-strip-copy"><strong>Close this tab — your bots stay in the game.</strong><span>Sessions live on the cloud runner, not in this browser. Reopen the dashboard from any device to check chat, change settings, or disconnect.</span></div>
    <a class="btn btn-ghost btn-sm" href="#/settings">Runner settings</a>
  </div>`;

  let content;
  if (!servers.length) {
    const step1 = accounts.length > 0;
    const step2 = servers.length > 0;
    const step3 = online > 0;
    content = `<div class="onboarding-card">
      <div class="onboarding-copy">
        <p class="eyebrow">GET STARTED</p>
        <h2>Put your first account in the cloud.</h2>
        <p>Three short steps. After the bot connects, you can close this tab, put your PC to sleep, and check in later from your phone or another computer.</p>
      </div>
      <div class="onboarding-steps">
        <div class="ob-step ${step1 ? "done" : ""}"><span class="ob-num">${step1 ? icon("check", 14) : "1"}</span><div><strong>Add a Minecraft account</strong><p>Sign in to Java or Bedrock with a Microsoft one-time code, or add an offline username.</p><button type="button" data-action="open-add-account">${step1 ? "Add another account" : "Add an account"} →</button></div></div>
        <div class="ob-step ${step2 ? "done" : ""}"><span class="ob-num">${step2 ? icon("check", 14) : "2"}</span><div><strong>Create a server folder</strong><p>Enter the server address, pick the accounts that should join, and choose which version to use.</p><button type="button" data-action="open-add-server">${step2 ? "Add another server" : "Add a server folder"} →</button></div></div>
        <div class="ob-step ${step3 ? "done" : ""}"><span class="ob-num">${step3 ? icon("check", 14) : "3"}</span><div><strong>Connect and close the tab</strong><p>The runner logs the bot in and keeps it online with Anti-AFK and Auto-Reconnect.</p>${servers.length && bots.length ? `<button type="button" data-action="connect-first">Connect first bot →</button>` : `<p style="margin:0">Waiting for steps 1 and 2.</p>`}</div></div>
      </div>
    </div>`;
  } else {
    content = `<div class="section-head"><h2>Server folders</h2><span class="section-note">${accounts.length} ${accounts.length === 1 ? "account" : "accounts"} across ${servers.length} ${servers.length === 1 ? "folder" : "folders"}</span></div>
    <div class="server-grid">${servers.map((server) => serverCardHtml(server)).join("")}</div>`;
  }
  return `<div class="view-head">
    <div><p class="eyebrow">CLOUD DASHBOARD</p><h1>Keep them online.</h1><p class="view-sub">Every bot below runs inside your cloud runner — not in this browser. Close the tab whenever you want; they stay connected.</p></div>
    <div class="view-head-actions">
      <button class="btn btn-ghost" type="button" data-action="open-add-account">${icon("user", 15)} Add account</button>
      <button class="btn btn-primary" type="button" data-action="open-add-server">${icon("plus", 15)} New server</button>
    </div>
  </div>${stats}${content}${cloudStrip}`;
}

function serverCardHtml(server) {
  const ids = server.accountIds || [];
  const accounts = ids.map((id) => accountById(id)).filter(Boolean);
  const bots = accounts.map((account) => getBot(server.id, account.id)).filter(Boolean);
  const onlineCount = bots.filter((bot) => bot.state === "online").length;
  const activeBots = bots.filter((bot) => botActive(bot));
  const anyInactive = bots.some((bot) => !botActive(bot));
  const first = accounts[0];
  const href = first
    ? `#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(first.id)}/console`
    : `#/server/${encodeURIComponent(server.id)}`;
  const rows = accounts.length
    ? accounts.map((account) => {
        const bot = getBot(server.id, account.id);
        const st = statusInfo(bot);
        const active = botActive(bot);
        let sub;
        if (st.state === "online") {
          sub = `${fmtDuration(bot.onlineSeconds)} online${Number.isFinite(bot.ping) ? ` · ${Math.round(bot.ping)} ms` : ""}`;
        } else if (st.state === "connecting") {
          sub = "Connecting to server…";
        } else if (st.state === "reconnecting") {
          sub = bot.message || "Reconnecting…";
        } else if (st.state === "error") {
          sub = bot.message || "Connection failed";
        } else {
          sub = `${account.username} · not connected`;
        }
        const tab = state.lastTabs[botKey(server.id, account.id)] || "console";
        return `<div class="mini-bot-row">
          <span class="avatar avatar-sm type-${esc(account.type)}">${accountInitial(account.name)}</span>
          <div class="mini-bot-meta"><strong>${esc(account.name)}</strong><small>${esc(sub)}</small></div>
          <span class="mini-bot-status ${st.state}">${st.label}</span>
          <div class="mini-bot-actions">
            <button class="icon-btn" type="button" data-action="bot-toggle" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}" title="${active ? "Disconnect" : "Connect"}" aria-label="${active ? "Disconnect" : "Connect"} ${esc(account.name)}">${icon(active ? "stop" : "play", 14)}</button>
            <a class="icon-btn" href="#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(account.id)}/${tab}" title="Open folder" aria-label="Open ${esc(account.name)}">${icon("chevronRight", 15)}</a>
          </div>
        </div>`;
      }).join("")
    : `<div class="card-empty">No accounts in this folder yet. <button type="button" data-action="open-add-account" data-server-id="${esc(server.id)}">Add one</button> or edit the server to assign accounts.</div>`;

  return `<article class="server-card">
    <div class="server-card-head">
      <span class="folder-icon">${icon("folder", 19)}</span>
      <div class="server-card-title"><h3>${esc(server.name)}</h3><span>${esc(serverAddress(server))} · ${editionLabel(server.edition)} · ${server.version === "auto" ? "Auto version" : esc(server.version)}</span></div>
      <span class="online-badge ${onlineCount > 0 ? "has-online" : ""}"><i></i>${onlineCount}/${accounts.length} online</span>
    </div>
    <div class="server-card-body"><div class="server-accounts">${rows}</div></div>
    <div class="server-card-foot">
      <a class="btn btn-primary-soft btn-xs" href="${href}">${icon("terminal", 13)} Open folder</a>
      ${anyInactive && accounts.length ? `<button class="btn btn-ghost btn-xs" type="button" data-action="server-connect-all" data-server-id="${esc(server.id)}">${icon("play", 12)} Connect all</button>` : ""}
      ${activeBots.length ? `<button class="btn btn-ghost btn-xs" type="button" data-action="server-disconnect-all" data-server-id="${esc(server.id)}">${icon("stop", 12)} Disconnect all</button>` : ""}
      <span class="spacer"></span>
      <button class="icon-btn subtle" type="button" data-action="edit-server" data-server-id="${esc(server.id)}" title="Edit server" aria-label="Edit ${esc(server.name)}">${icon("edit", 14)}</button>
    </div>
  </article>`;
}

/* --------------------------------------------------------------------------
   Server view and bot header
   -------------------------------------------------------------------------- */

function fakeBot(server, account) {
  return {
    botId: botKey(server.id, account.id),
    serverId: server.id,
    accountId: account.id,
    accountName: account.name,
    username: account.username,
    accountType: account.type,
    serverName: server.name,
    serverAddress: server.address,
    edition: server.edition,
    state: "offline",
    message: "",
    desiredOnline: false,
    connectedAt: null,
    startedAt: null,
    onlineSeconds: 0,
    reconnects: 0,
    nextRetryAt: null,
    ping: null,
    health: null,
    food: null,
    level: null,
    xp: null,
    position: null,
    block: null,
    heldSlot: 0,
    heldItem: null,
    version: null,
    players: [],
    inventory: [],
    proxyName: null,
    settings: settingsFor(null),
    chat: [],
    activity: []
  };
}

function botHeaderHtml(server, account, bot) {
  const st = statusInfo(bot);
  const active = botActive(bot);
  const parts = [];
  if (st.state === "online") {
    parts.push(`${fmtDuration(bot.onlineSeconds)} online`);
    if (Number.isFinite(bot.ping)) parts.push(`${Math.round(bot.ping)} ms`);
    parts.push(`${(bot.players || []).length} ${(bot.players || []).length === 1 ? "player" : "players"} online`);
    if (bot.version) parts.push(`v${esc(bot.version)}`);
    if (bot.proxyName) parts.push(`via ${esc(bot.proxyName)}`);
  } else if (st.state === "connecting") {
    parts.push(`Connecting to ${esc(serverAddress(server))}…`);
  } else if (st.state === "reconnecting") {
    parts.push(esc(bot.message || "Connection lost. Reconnecting…"));
    if (bot.nextRetryAt) {
      const seconds = Math.max(0, Math.ceil((bot.nextRetryAt - Date.now()) / 1000));
      parts.push(`retrying in ${seconds}s`);
    }
  } else if (st.state === "error") {
    parts.push(esc(bot.message || "Connection failed."));
  } else {
    parts.push(`Not connected · ${esc(account.username)}`);
  }
  const subHtml = parts
    .map((part, index) => {
      const text = index === 0 && st.state === "error" ? `<span class="error-text">${part}</span>` : part;
      return `${index > 0 ? `<span class="sep">·</span>` : ""}<span>${text}</span>`;
    })
    .join("");
  const miniStats = st.state === "online"
    ? `<div class="bot-mini-stats"><span>${icon("wifi", 13)}${Number.isFinite(bot.ping) ? Math.round(bot.ping) : "—"} ms</span><span>${icon("heart", 13)}${Number.isFinite(bot.health) ? Math.round(bot.health) : "—"}/20</span><span>${icon("timer", 13)}${fmtDuration(bot.onlineSeconds)}</span></div>`
    : "";
  return `<div class="bot-header" id="botHeader">
    <div class="bot-identity">
      <span class="avatar avatar-lg type-${esc(account.type)}">${accountInitial(account.name)}</span>
      <div>
        <div class="bot-title-line"><h2>${esc(account.name)}</h2><span class="badge badge-type type-${esc(account.type)}">${typeLabel(account.type)}</span><span class="badge state-badge ${st.state}"><i class="dot"></i>${st.label}</span></div>
        <div class="bot-sub">${subHtml}</div>
      </div>
    </div>
    <div class="bot-controls">
      ${miniStats}
      <button class="btn ${active ? "btn-ghost" : "btn-primary"} btn-sm" type="button" data-action="bot-toggle" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}">${icon(active ? "stop" : "play", 13)} ${active ? "Disconnect" : "Connect"}</button>
    </div>
  </div>`;
}

function subTabsHtml(server, account, bot, activeTab) {
  const counts = {
    console: (bot.chat || []).length || "",
    players: (bot.players || []).length || "",
    activity: (bot.activity || []).length || ""
  };
  const tabs = [
    ["console", "Console", "terminal"],
    ["inventory", "Inventory", "package"],
    ["stats", "Stats", "barChart"],
    ["players", "Players", "users"],
    ["activity", "Activity", "activity"],
    ["settings", "Settings", "settings"]
  ];
  return `<nav class="sub-tabs" aria-label="Account views">${tabs
    .map(([id, label, iconName]) => {
      const href = `#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(account.id)}/${id}`;
      const count = counts[id];
      return `<a class="sub-tab ${activeTab === id ? "active" : ""}" href="${href}" data-tab-link="${id}">${icon(iconName, 14)} ${label}${count ? `<span class="tab-count">${count}</span>` : ""}</a>`;
    })
    .join("")}</nav>`;
}

function accountTabsHtml(server, activeAccountId) {
  const snap = state.snapshot;
  const tabs = (server.accountIds || [])
    .map((accountId) => {
      const account = accountById(accountId);
      if (!account) return "";
      const bot = getBot(server.id, accountId);
      const st = statusInfo(bot);
      const active = accountId === activeAccountId;
      const tab = state.lastTabs[botKey(server.id, accountId)] || "console";
      const href = `#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(accountId)}/${tab}`;
      return `<div class="account-tab ${active ? "is-active" : ""}"><a class="account-tab-link" href="${href}"><span class="avatar avatar-sm type-${esc(account.type)}">${accountInitial(account.name)}</span><span class="account-tab-text"><strong>${esc(account.name)}</strong><small>${st.label}</small></span></a></div>`;
    })
    .join("");
  return tabs + `<button class="account-tab add-tab" type="button" data-action="open-add-account" data-server-id="${esc(server.id)}">${icon("plus", 13)} Add account</button>`;
}

function serverHeadActionsHtml(server, bots) {
  const anyInactive = bots.some((bot) => !botActive(bot));
  const activeCount = bots.filter((bot) => botActive(bot)).length;
  return `<button class="btn btn-ghost btn-sm" type="button" data-action="edit-server" data-server-id="${esc(server.id)}">${icon("edit", 14)} Edit server</button>
    ${anyInactive ? `<button class="btn btn-primary btn-sm" type="button" data-action="server-connect-all" data-server-id="${esc(server.id)}">${icon("play", 13)} Connect all</button>` : ""}
    ${activeCount > 0 ? `<button class="btn btn-ghost btn-sm" type="button" data-action="server-disconnect-all" data-server-id="${esc(server.id)}">${icon("stop", 13)} Disconnect all</button>` : ""}`;
}

function renderServerView() {
  const route = state.route;
  const server = serverById(route.serverId);
  if (!server) {
    return `<div class="empty-folder-card"><div class="empty-folder-icon">${icon("folder", 24)}</div><h2>Server folder not found</h2><p>It may have been deleted from another device.</p><div class="hero-actions"><a class="btn btn-primary" href="#/overview">Back to overview</a></div></div>`;
  }
  const ids = server.accountIds || [];
  if (!ids.length) {
    return `<div class="view-head server-head"><div class="server-title-wrap"><span class="folder-badge">${icon("folder", 22)}</span><div><div class="breadcrumb-line"><a href="#/overview">Overview</a>${icon("chevronRight", 11)}<span>${esc(server.name)}</span></div><h1>${esc(server.name)}</h1><div class="server-meta"><span class="meta-chip">${icon("server", 12)} ${editionLabel(server.edition)} · ${esc(serverAddress(server))}</span><span class="meta-chip">${server.version === "auto" ? "Auto version" : esc(server.version)}</span></div></div></div><div class="view-head-actions"><button class="btn btn-ghost btn-sm" type="button" data-action="edit-server" data-server-id="${esc(server.id)}">${icon("edit", 14)} Edit server</button></div></div>
      <div class="empty-folder-card"><div class="empty-folder-icon">${icon("users", 24)}</div><h2>This folder has no accounts yet</h2><p>Add a ${server.edition === "bedrock" ? "Bedrock or offline" : "Java or offline"} account to this folder, then connect it to ${esc(server.name)}.</p><div class="hero-actions"><button class="btn btn-primary" type="button" data-action="open-add-account" data-server-id="${esc(server.id)}">${icon("plus", 15)} Add account to folder</button><button class="btn btn-ghost" type="button" data-action="edit-server" data-server-id="${esc(server.id)}">Assign existing accounts</button></div></div>`;
  }
  const requestedId = ids.includes(route.accountId) ? route.accountId : ids[0];
  const account = accountById(requestedId);
  if (!account) {
    return `<div class="empty-folder-card"><div class="empty-folder-icon">${icon("users", 24)}</div><h2>Account not found</h2><p>The account in this folder was removed. Edit the server to pick another one.</p><div class="hero-actions"><button class="btn btn-primary" type="button" data-action="edit-server" data-server-id="${esc(server.id)}">Edit server</button></div></div>`;
  }
  const tab = VALID_TABS.includes(route.tab) ? route.tab : "console";
  state.route.accountId = requestedId;
  state.route.tab = tab;
  state.lastTabs[botKey(server.id, requestedId)] = tab;
  const runtime = getBot(server.id, requestedId) || fakeBot(server, account);
  const tabRoute = { ...route, accountId: requestedId, tab };
  const bots = ids.map((id) => getBot(server.id, id));
  const onlineCount = bots.filter((bot) => bot?.state === "online").length;
  const defaultProxy = server.defaultProxyId ? state.snapshot.proxies?.find((proxy) => proxy.id === server.defaultProxyId) : null;

  const composeHtml = tab === "console" ? consoleComposeHtml(server, account, runtime) : "";
  return `<div class="view-head server-head">
    <div class="server-title-wrap">
      <span class="folder-badge">${icon("folder", 22)}</span>
      <div>
        <div class="breadcrumb-line"><a href="#/overview">Overview</a>${icon("chevronRight", 11)}<span>${esc(server.name)}</span></div>
        <h1>${esc(server.name)}</h1>
        <div class="server-meta">
          <span class="meta-chip">${icon("server", 12)} ${editionLabel(server.edition)} · ${esc(serverAddress(server))}</span>
          <span class="meta-chip">${server.version === "auto" ? "Auto version" : `Version ${esc(server.version)}`}</span>
          ${defaultProxy ? `<span class="meta-chip">${icon("globe", 12)} Proxy: ${esc(defaultProxy.name)}</span>` : `<span class="meta-chip">${icon("globe", 12)} Direct connection</span>`}
          <span class="meta-chip status-chip ${onlineCount > 0 ? "has-online" : ""}" id="serverOnlineChip">${icon("wifi", 12)} ${onlineCount}/${ids.length} online</span>
        </div>
      </div>
    </div>
    <div class="view-head-actions" id="serverHeadActions">${serverHeadActionsHtml(server, bots)}</div>
  </div>
  <div class="account-tabs" id="accountTabs">${accountTabsHtml(server, requestedId)}</div>
  <div id="botHeaderWrap">${botHeaderHtml(server, account, runtime)}</div>
  <div id="botTabsWrap">${subTabsHtml(server, account, runtime, tab)}</div>
  <div class="tab-pane" id="livePane">${tabPaneHtml(tabRoute, server, account, runtime)}</div>
  ${composeHtml}`;
}

function refreshLiveView() {
  const route = state.route;
  if (route.view === "overview" || route.view === "accounts") {
    renderView();
    return;
  }
  if (route.view !== "server") return;
  const server = serverById(route.serverId);
  const account = accountById(route.accountId);
  if (!server || !account) {
    renderView();
    return;
  }
  const bot = getBot(server.id, account.id) || fakeBot(server, account);
  const tab = VALID_TABS.includes(route.tab) ? route.tab : "console";
  const currentBots = (server.accountIds || []).map((id) => getBot(server.id, id));
  const onlineCount = currentBots.filter((item) => item?.state === "online").length;
  const ids = server.accountIds || [];
  const headActions = $("serverHeadActions");
  if (headActions) headActions.innerHTML = serverHeadActionsHtml(server, currentBots);
  const onlineChip = $("serverOnlineChip");
  if (onlineChip) {
    onlineChip.className = `meta-chip status-chip ${onlineCount > 0 ? "has-online" : ""}`;
    onlineChip.innerHTML = `${icon("wifi", 12)} ${onlineCount}/${ids.length} online`;
  }
  const accountTabs = $("accountTabs");
  if (accountTabs) accountTabs.innerHTML = accountTabsHtml(server, account.id);
  const headerWrap = $("botHeaderWrap");
  if (headerWrap) headerWrap.innerHTML = botHeaderHtml(server, account, bot);
  const tabsWrap = $("botTabsWrap");
  if (tabsWrap) tabsWrap.innerHTML = subTabsHtml(server, account, bot, tab);
  const pane = $("livePane");
  if (pane && tab !== "settings" && tab !== "console") {
    pane.innerHTML = tabPaneHtml({ ...route, accountId: account.id, tab }, server, account, bot);
  }
  if (tab === "console") syncConsoleCompose(bot);
}

function chatLineHtml(entry) {
  const kinds = ["chat", "system", "sent"];
  const kind = kinds.includes(entry?.kind) ? entry.kind : "chat";
  return `<div class="chat-line chat-${kind}"><span class="chat-time">${fmtTime(entry?.at)}</span><span class="chat-text">${esc(entry?.message || "")}</span></div>`;
}

function chatLogHtml(bot) {
  const chat = (bot.chat || []).slice(-80);
  if (!chat.length) {
    return `<div class="chat-line"><span class="chat-time"></span><span class="chat-text chat-welcome">No messages yet. Server chat and messages you send appear here — and keep arriving while this tab is closed.</span></div>`;
  }
  return chat.map(chatLineHtml).join("");
}

function consoleComposeHtml(server, account, bot) {
  const online = bot.state === "online";
  const placeholder = online ? "Type a message or command…" : botActive(bot) ? "Waiting for the bot to come online…" : "Connect the account to chat";
  return `<form class="console-compose" data-form="chat" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}">
    <span class="compose-prefix">${icon("message", 15)}</span>
    <input type="text" name="message" maxlength="256" placeholder="${placeholder}" autocomplete="off" aria-label="Chat message" ${online ? "" : "disabled"}>
    <button class="btn btn-primary btn-sm" type="submit" ${online ? "" : "disabled"}>${icon("send", 14)} Send</button>
  </form>
  <div class="console-hint">Messages and commands like <code>/home</code> or <code>/afk</code> go to the server. Chat history stays on the runner after you close this tab.</div>`;
}

function syncConsoleCompose(bot) {
  const form = document.querySelector(".console-compose");
  if (!form) return;
  const online = bot.state === "online";
  const input = form.querySelector("input[name='message']");
  const button = form.querySelector("button[type='submit']");
  if (input) {
    input.disabled = !online;
    input.placeholder = online ? "Type a message or command…" : botActive(bot) ? "Waiting for the bot to come online…" : "Connect the account to chat";
  }
  if (button) button.disabled = !online;
}

/* --------------------------------------------------------------------------
   Tab panes: console, inventory, stats, players, activity, settings
   -------------------------------------------------------------------------- */

function paneEmptyHtml(iconName, title, text) {
  return `<div class="pane-empty"><span>${icon(iconName, 20)}</span><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`;
}

function tabPaneHtml(route, server, account, bot) {
  switch (route.tab) {
    case "inventory": return inventoryPaneHtml(server, account, bot);
    case "stats": return statsPaneHtml(server, account, bot);
    case "players": return playersPaneHtml(account, bot);
    case "activity": return activityPaneHtml(bot);
    case "settings": return settingsPaneHtml(server, account, bot);
    default: return `<div class="chat-log" id="chatLog">${chatLogHtml(bot)}</div>`;
  }
}

function itemColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${hash} 62% 42%)`;
}

function itemSlotHtml(item, opts = {}) {
  const filled = Boolean(item);
  const count = filled ? item.count || 1 : 0;
  const label = filled ? `${item.displayName || item.name}${count > 1 ? ` ×${count}` : ""}` : opts.emptyTitle || "Empty slot";
  const style = filled ? ` style="--item-color:${itemColor(item.name || item.displayName || "item")}"` : "";
  const glyphText = filled ? String(item.displayName || item.name || "?").trim().charAt(0).toUpperCase() || "?" : "";
  const glyph = filled ? `<span class="item-glyph">${esc(glyphText)}</span>${count > 1 ? `<span class="item-count">${count}</span>` : ""}` : "";
  const num = opts.showNum ? `<span class="slot-num">${opts.showNum}</span>` : "";
  const cls = `inv-slot ${filled ? "filled" : ""} ${opts.held ? "held" : ""}`;
  if (opts.button) {
    return `<button type="button" class="${cls}" data-action="select-slot" data-slot="${opts.slotIndex}"${style} title="${esc(label)}" aria-label="${esc(label)}">${glyph}${num}</button>`;
  }
  return `<div class="${cls}"${style} title="${esc(label)}">${glyph}${num}</div>`;
}

function inventoryPaneHtml(server, account, bot) {
  if (server.edition !== "java") {
    return paneEmptyHtml("package", "Inventory is for Java accounts", "Bedrock does not expose inventory through the Bedrock protocol. Chat, stats, player list and automation still work for this account.");
  }
  if (bot.state !== "online") {
    return paneEmptyHtml("package", "Inventory appears when the bot is online", `Connect ${account.name} to see its hotbar, main inventory, armor and held item.`);
  }
  const bySlot = new Map((bot.inventory || []).map((item) => [item.slot, item]));
  const heldSlot = Math.max(0, Math.min(8, Number(bot.heldSlot) || 0));
  const hotbar = [36, 37, 38, 39, 40, 41, 42, 43, 44]
    .map((slot, index) => itemSlotHtml(bySlot.get(slot), {
      button: true,
      slotIndex: index,
      showNum: index + 1,
      held: heldSlot === index,
      emptyTitle: `Hotbar slot ${index + 1} (empty)`
    }))
    .join("");
  const main = Array.from({ length: 27 }, (_, index) => index + 9)
    .map((slot) => itemSlotHtml(bySlot.get(slot), { emptyTitle: `Inventory slot (empty)` }))
    .join("");
  const armor = [[5, "Helmet"], [6, "Chestplate"], [7, "Leggings"], [8, "Boots"], [45, "Off-hand"]]
    .map(([slot, title]) => itemSlotHtml(bySlot.get(slot), { emptyTitle: `${title} (empty)` }))
    .join("");
  const heldItem = bySlot.get(36 + heldSlot);
  const heldName = heldItem ? heldItem.displayName || heldItem.name : bot.heldItem || null;
  const heldMeta = heldItem
    ? `Hotbar slot ${heldSlot + 1} · ×${heldItem.count || 1} · ${heldItem.name}`
    : `Hotbar slot ${heldSlot + 1} · nothing selected`;
  return `<div class="inventory-layout">
    <div class="inner-card inv-main">
      <div class="inv-section-head"><h3>Hotbar</h3><span>Slot ${heldSlot + 1} held</span></div>
      <div class="inv-grid">${hotbar}</div>
      <div class="inv-section-head"><h3>Inventory</h3><span>${(bot.inventory || []).length} stacks stored</span></div>
      <div class="inv-grid">${main}</div>
      <div class="inv-note">${icon("info", 13)} Click a hotbar slot to hold it. Changes reach the server immediately.</div>
    </div>
    <div class="inv-side">
      <div class="inner-card held-card">
        <p class="eyebrow">HELD ITEM</p>
        <div class="held-icon">${heldName ? esc(String(heldName).trim().charAt(0).toUpperCase()) : icon("hand", 22)}</div>
        <h3>${esc(heldName || "Empty hand")}</h3>
        <span>${esc(heldMeta)}</span>
        <div class="held-actions"><button class="btn btn-primary-soft btn-sm btn-block" type="button" data-action="use-item" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}" ${heldName ? "" : "disabled"}>${icon("hand", 14)} Use held item</button></div>
      </div>
      <div class="inner-card armor-card">
        <h3>Armor &amp; off-hand</h3>
        <div class="inv-grid armor-grid">${armor}</div>
      </div>
    </div>
  </div>`;
}

function statsPaneHtml(server, account, bot) {
  const hasStats = Number.isFinite(bot.health) || bot.position || bot.state === "online" || bot.state === "reconnecting";
  if (!hasStats) {
    return paneEmptyHtml("barChart", "Live stats appear after connecting", `Connect ${account.name} to see health, hunger, experience, position, ping and session details.`);
  }
  const health = Number.isFinite(bot.health) ? Math.max(0, Math.min(20, Number(bot.health))) : null;
  const food = Number.isFinite(bot.food) ? Math.max(0, Math.min(20, Number(bot.food))) : null;
  const level = bot.level ?? null;
  const xpRaw = Number(bot.xp);
  const xpPct = Number.isFinite(xpRaw) ? Math.max(0, Math.min(100, xpRaw <= 1 ? xpRaw * 100 : xpRaw)) : null;
  const ping = Number.isFinite(bot.ping) ? Math.round(bot.ping) : null;
  const pos = bot.position;
  const settings = settingsFor(bot);
  const versionText = bot.version || (server.version === "auto" ? "Auto-detected" : server.version);
  return `<div class="stats-detail-grid">
    <div class="stat-detail">
      <div class="detail-label"><span>HEALTH</span>${icon("heart", 14)}</div>
      <div class="detail-big">${health == null ? "—" : Math.round(health * 10) / 10}<small>/ 20</small></div>
      <div class="vital-bar health"><i style="width:${health == null ? 0 : (health / 20) * 100}%"></i></div>
      <div class="detail-sub">${health == null ? "Waiting for data" : health <= 4 ? "Low health" : "Healthy"}</div>
    </div>
    <div class="stat-detail">
      <div class="detail-label"><span>HUNGER</span>${icon("utensils", 14)}</div>
      <div class="detail-big">${food == null ? "—" : Math.round(food * 10) / 10}<small>/ 20</small></div>
      <div class="vital-bar hunger"><i style="width:${food == null ? 0 : (food / 20) * 100}%"></i></div>
      <div class="detail-sub">${food == null ? "Waiting for data" : settings.autoEat ? "Auto Eat is on" : "Auto Eat is off"}</div>
    </div>
    <div class="stat-detail">
      <div class="detail-label"><span>EXPERIENCE</span>${icon("sparkles", 14)}</div>
      <div class="detail-big">Level ${level ?? "—"}</div>
      <div class="vital-bar xp"><i style="width:${xpPct == null ? 0 : xpPct}%"></i></div>
      <div class="detail-sub">${xpPct == null ? "Waiting for data" : `${Math.round(xpPct)}% to the next level`}</div>
    </div>
    <div class="stat-detail">
      <div class="detail-label"><span>PING</span>${icon("wifi", 14)}</div>
      <div class="detail-big">${ping == null ? "—" : ping}<small>ms</small></div>
      <div class="vital-bar"><i style="width:${ping == null ? 0 : Math.max(4, Math.min(100, 100 - ping / 5))}%; background:linear-gradient(90deg,#10b981,#6ee7b7)"></i></div>
      <div class="detail-sub">${ping == null ? "Waiting for data" : ping < 80 ? "Great connection" : ping < 200 ? "Playable connection" : "High latency"}</div>
    </div>
    <div class="stat-detail wide">
      <div class="detail-label"><span>POSITION</span>${icon("compass", 14)}</div>
      <div class="xyz-grid">
        <div><small>X</small><b>${pos && Number.isFinite(pos.x) ? Number(pos.x).toFixed(1) : "—"}</b></div>
        <div><small>Y</small><b>${pos && Number.isFinite(pos.y) ? Number(pos.y).toFixed(1) : "—"}</b></div>
        <div><small>Z</small><b>${pos && Number.isFinite(pos.z) ? Number(pos.z).toFixed(1) : "—"}</b></div>
      </div>
      <div class="detail-sub">${pos ? "Live position reported by the server" : "Position appears once the bot spawns in the world"}</div>
    </div>
    <div class="stat-detail wide">
      <div class="detail-label"><span>WORLD BLOCK</span>${icon("layers", 14)}</div>
      <div class="detail-string">${esc(bot.block || "—")}</div>
      <div class="detail-sub">Server ${esc(serverAddress(server))} · ${editionLabel(server.edition)} · ${server.version === "auto" ? "auto version" : `version ${esc(server.version)}`}</div>
    </div>
    <div class="stat-detail">
      <div class="detail-label"><span>VERSION</span>${icon("server", 14)}</div>
      <div class="detail-string">${esc(versionText)}</div>
      <div class="detail-sub">${editionLabel(server.edition)} connection</div>
    </div>
    <div class="stat-detail">
      <div class="detail-label"><span>ROUTE</span>${icon("globe", 14)}</div>
      <div class="detail-string">${esc(bot.proxyName || "Direct")}</div>
      <div class="detail-sub">${bot.proxyName ? "SOCKS5 proxy" : "No proxy for this session"}</div>
    </div>
    <div class="stat-detail wide">
      <div class="detail-label"><span>SESSION</span>${icon("timer", 14)}</div>
      <div class="detail-big">${fmtDuration(bot.onlineSeconds)}</div>
      <div class="detail-sub">Reconnects: ${bot.reconnects || 0} · Auto-Reconnect ${settings.autoReconnect ? "on" : "off"} · Anti-AFK ${settings.antiAfk ? "on" : "off"}</div>
    </div>
  </div>`;
}

function playersPaneHtml(account, bot) {
  if (bot.state !== "online") {
    return paneEmptyHtml("users", "Players appear after connecting", `Connect ${account.name} to see who else is on the server, their ping and game mode.`);
  }
  const players = bot.players || [];
  if (!players.length) {
    return paneEmptyHtml("users", "No player list yet", "Some servers hide their player list. It appears here as soon as the server shares it.");
  }
  const rows = players.map((player) => `<div class="player-row">
    <span class="player-avatar">${accountInitial(player.name)}</span>
    <span class="player-name">${esc(player.name || "Player")}${player.self ? `<span class="you-tag">you</span>` : ""}</span>
    <span class="player-ping">${Number.isFinite(player.ping) ? `${Math.round(player.ping)} ms` : "—"}</span>
    <span class="player-gamemode">${esc(player.gamemode || "unknown")}</span>
  </div>`).join("");
  return `<div class="inner-card players-card">
    <div class="players-head"><h3>Players online</h3><span>${players.length} ${players.length === 1 ? "player" : "players"}</span></div>
    <div class="player-list">${rows}</div>
  </div>`;
}

function activityIconClass(type) {
  const map = {
    connected: "green", connect: "green", online: "green",
    disconnected: "amber", disconnect: "amber", reconnect: "amber",
    error: "red", kick: "red",
    macro: "violet", account: "violet", settings: "violet", server: "violet", proxy: "violet"
  };
  return map[String(type || "").toLowerCase()] || "";
}

function activityIconName(type) {
  const t = String(type || "").toLowerCase();
  if (["connected", "connect", "online", "reconnect"].includes(t)) return "wifi";
  if (["disconnected", "disconnect", "kick"].includes(t)) return "power";
  if (t === "error") return "alert";
  if (t === "account") return "user";
  if (t === "settings") return "settings";
  if (t === "server") return "folder";
  if (t === "proxy") return "globe";
  if (t === "macro") return "zap";
  return "info";
}

function activityRowHtml(entry) {
  return `<div class="activity-row">
    <span class="activity-icon ${activityIconClass(entry.type)}">${icon(activityIconName(entry.type), 14)}</span>
    <div class="activity-copy"><p>${esc(entry.message || "")}</p><small>${esc(activityContext(entry))}</small></div>
    <time datetime="${esc(new Date(Number(entry.at) || Date.now()).toISOString())}" title="${esc(fmtDateTime(entry.at))}">${fmtAgo(entry.at)}</time>
  </div>`;
}

function activityContext(entry) {
  const parts = [];
  if (entry.serverId) {
    const server = serverById(entry.serverId);
    if (server) parts.push(server.name);
  }
  if (entry.botId) {
    const accountId = String(entry.botId).split(":").slice(1).join(":");
    const account = accountById(accountId);
    if (account) parts.push(account.name);
  }
  if (!parts.length) parts.push("Runner");
  return `${parts.join(" · ")} · ${fmtDateTime(entry.at)}`;
}

function activityPaneHtml(bot) {
  const entries = bot.activity || [];
  return `<div class="inner-card activity-feed">
    <div class="feed-head"><h3>Account activity</h3><span>${entries.length} recent ${entries.length === 1 ? "event" : "events"}</span></div>
    ${entries.length
      ? `<div class="activity-timeline">${entries.map(activityRowHtml).join("")}</div>`
      : `<div class="pane-empty compact"><span>${icon("activity", 20)}</span><strong>No activity yet</strong><p>Connections, reconnects, automation and setting changes for this account appear here.</p></div>`}
  </div>`;
}

/* --------------------------------------------------------------------------
   Per-bot settings pane (drafts keep edits while live updates arrive)
   -------------------------------------------------------------------------- */

function getSettingsDraft(bot) {
  const id = bot.botId;
  const dirty = state.dirtyBots.has(id);
  const current = state.settingsDrafts[id];
  if (!current) {
    state.settingsDrafts[id] = settingsFor(bot);
  } else if (!dirty) {
    const fresh = settingsFor(bot);
    if (JSON.stringify(current) !== JSON.stringify(fresh)) state.settingsDrafts[id] = fresh;
  }
  return state.settingsDrafts[id];
}

function clampNumber(value, min, max, fallback) {
  if (value === "" || value === null || value === undefined) return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function settingsPaneHtml(server, account, bot) {
  const draft = getSettingsDraft(bot);
  const dirty = state.dirtyBots.has(bot.botId);
  const schedule = Array.isArray(draft.schedule) ? draft.schedule : [];
  const scheduleRows = schedule.map((item) => `<div class="schedule-row" data-schedule-id="${esc(item.id)}">
    <input type="text" data-field="command" maxlength="256" value="${esc(item.command || "")}" placeholder="/afk" aria-label="Scheduled command" spellcheck="false">
    <div class="number-inline"><input type="number" data-field="intervalSec" min="10" max="86400" value="${esc(clampNumber(item.intervalSec, 10, 86400, 60))}" aria-label="Interval in seconds"><span>sec</span></div>
    <label class="check-inline" title="Enable or pause this command"><input type="checkbox" data-field="enabled" ${item.enabled ? "checked" : ""}><span>On</span></label>
    <button class="icon-btn" type="button" data-action="remove-schedule" data-schedule-id="${esc(item.id)}" title="Remove command" aria-label="Remove command">${icon("trash", 14)}</button>
  </div>`).join("");

  const switchRow = (key, title, desc) => `<label class="setting-row"><div><strong>${title}</strong><small>${desc}</small></div><span class="switch"><input type="checkbox" data-setting="${key}" ${draft[key] ? "checked" : ""}><i></i></span></label>`;
  const numberRow = (key, title, desc, min, max, unit) => `<label class="setting-row"><div><strong>${title}</strong><small>${desc}</small></div><span class="number-inline"><input type="number" data-setting="${key}" min="${min}" max="${max}" value="${esc(clampNumber(draft[key], min, max, DEFAULT_SETTINGS[key]))}" aria-label="${title}"><span>${unit}</span></span></label>`;

  return `<div class="settings-pane" data-bot-id="${esc(bot.botId)}">
    <div class="settings-columns">
      <div class="setting-card">
        <div class="setting-card-head"><span class="card-icon">${icon("wifi", 16)}</span><div><h3>Connection</h3><p>Keep ${esc(account.name)} in the game automatically.</p></div></div>
        ${switchRow("autoReconnect", "Auto-Reconnect", "Rejoin after a kick, server restart or network drop. Runs in the cloud, even with this tab closed.")}
        ${numberRow("reconnectDelay", "Reconnect delay", "Base wait between attempts. The runner backs off up to 5 minutes on repeated failures.", 3, 600, "sec")}
        <div class="callout" style="margin-top:12px">${icon("info", 14)}<span>The runner remembers that this bot should be online. After a runner restart it reconnects on its own.</span></div>
      </div>
      <div class="setting-card">
        <div class="setting-card-head"><span class="card-icon">${icon("sparkles", 16)}</span><div><h3>In-game automation</h3><p>Small actions that keep the session active and healthy.</p></div></div>
        ${switchRow("antiAfk", "Anti-AFK", "Periodically swings, looks around and jumps so the server does not mark the account idle.")}
        ${numberRow("antiAfkInterval", "Anti-AFK interval", "How often the bot performs an Anti-AFK action.", 10, 600, "sec")}
        ${switchRow("autoRespawn", "Auto-Respawn", "Automatically respawn at the bed or world spawn after dying.")}
        ${switchRow("autoEat", "Auto Eat", "Uses food from the inventory when hunger drops below 7 (14/20). Java only.")}
        <div class="callout" style="margin-top:12px">${icon("info", 14)}<span>Use AFK automation only on servers where it is allowed. It does not bypass anti-cheat, bans or captchas.</span></div>
      </div>
    </div>
    <div class="setting-card">
      <div class="setting-card-head"><span class="card-icon">${icon("terminal", 16)}</span><div><h3>Scheduled commands</h3><p>Send chat commands on a timer while this account is online.</p></div></div>
      ${schedule.length
        ? `<div class="schedule-list">${scheduleRows}</div>`
        : `<div class="schedule-empty">No scheduled commands yet. Add one to send things like <code>/afk</code> or <code>/kit daily</code> on a timer.</div>`}
      <button class="btn btn-ghost btn-sm btn-block schedule-add" type="button" data-action="add-schedule">${icon("plus", 14)} Add scheduled command</button>
    </div>
    <div class="settings-save">
      <span id="settingsSaveNote">${dirty ? "You have unsaved changes. They apply immediately when you save — the bot stays connected." : "Settings are stored on the runner and apply on every device."}</span>
      <div class="inline-actions">
        <button class="btn btn-ghost btn-sm ${dirty ? "" : "hidden"}" type="button" data-action="discard-settings" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}">Discard</button>
        <button class="btn btn-primary btn-sm" type="button" data-action="save-settings" data-server-id="${esc(server.id)}" data-account-id="${esc(account.id)}" ${dirty ? "" : "disabled"}>${icon("check", 14)} Save settings</button>
      </div>
    </div>
  </div>`;
}

function normalizeDraftSettings(draft) {
  const schedule = (Array.isArray(draft.schedule) ? draft.schedule : [])
    .map((item, index) => ({
      id: item.id || `cmd_${index}_${Date.now().toString(36)}`,
      command: String(item.command || "").trim().slice(0, 256),
      intervalSec: clampNumber(item.intervalSec, 10, 86400, 60),
      enabled: Boolean(item.enabled)
    }))
    .filter((item) => item.command);
  return {
    autoReconnect: Boolean(draft.autoReconnect),
    reconnectDelay: clampNumber(draft.reconnectDelay, 3, 600, 15),
    antiAfk: Boolean(draft.antiAfk),
    antiAfkInterval: clampNumber(draft.antiAfkInterval, 10, 600, 45),
    autoRespawn: Boolean(draft.autoRespawn),
    autoEat: Boolean(draft.autoEat),
    schedule
  };
}

function syncSettingsBar(botId) {
  const dirty = state.dirtyBots.has(botId);
  const note = $("settingsSaveNote");
  if (note) note.textContent = dirty ? "You have unsaved changes. They apply immediately when you save — the bot stays connected." : "Settings are stored on the runner and apply on every device.";
  const saveBtn = document.querySelector('[data-action="save-settings"]');
  if (saveBtn) saveBtn.disabled = !dirty;
  const discardBtn = document.querySelector('[data-action="discard-settings"]');
  if (discardBtn) discardBtn.classList.toggle("hidden", !dirty);
}

function markBotDirty(botId) {
  state.dirtyBots.add(botId);
  syncSettingsBar(botId);
}

/* --------------------------------------------------------------------------
   Accounts view
   -------------------------------------------------------------------------- */

function renderAccountsView() {
  const snap = state.snapshot;
  const accounts = snap.accounts || [];
  const servers = snap.servers || [];
  const bots = snap.bots || {};
  const pendingAccounts = new Set((snap.pendingAuths || []).map((item) => item.relinkAccountId).filter(Boolean));

  const cards = accounts.map((account) => {
    const onServers = servers.filter((server) => (server.accountIds || []).includes(account.id));
    const onlineCount = onServers.filter((server) => bots[botKey(server.id, account.id)]?.state === "online").length;
    const canRelink = account.type === "java" || account.type === "bedrock";
    const pending = pendingAccounts.has(account.id);
    return `<article class="account-card">
      <div class="account-card-top">
        <span class="avatar avatar-md type-${esc(account.type)}">${accountInitial(account.name)}</span>
        <div class="account-card-name"><h3>${esc(account.name)}</h3><span>${esc(account.username)}</span></div>
        <span class="badge badge-type type-${esc(account.type)}">${typeLabel(account.type)}</span>
      </div>
      <div class="account-card-meta">
        <div><span>Type</span><strong>${typeLabel(account.type)}</strong></div>
        <div><span>Folders</span><strong>${onServers.length}</strong></div>
        <div><span>Online</span><strong class="${onlineCount > 0 ? "green" : ""}">${onlineCount}/${onServers.length}</strong></div>
      </div>
      ${pending ? `<div class="pending-inline"><span class="spinner"></span><span>Waiting for Microsoft sign-in…</span></div>` : ""}
      <div class="account-card-actions">
        ${canRelink ? `<button class="btn btn-ghost btn-xs" type="button" data-action="account-relink" data-account-id="${esc(account.id)}" ${pending ? "disabled" : ""}>${icon("refresh", 13)} ${pending ? "Signing in…" : "Refresh sign-in"}</button>` : ""}
        <button class="btn btn-danger-ghost btn-xs" type="button" data-action="account-delete" data-account-id="${esc(account.id)}">${icon("trash", 13)} Delete</button>
      </div>
    </article>`;
  }).join("");

  const addCard = `<button class="account-card add-account-card" type="button" data-action="open-add-account"><span class="add-circle">${icon("plus", 18)}</span><strong>Add account</strong><span>Java, Bedrock or offline username</span></button>`;

  const body = accounts.length
    ? `<div class="account-grid">${cards}${addCard}</div>`
    : `<div class="empty-wide"><div class="empty-folder-icon">${icon("users", 24)}</div><h2>No accounts yet</h2><p>Add a Java or Bedrock account with a Microsoft one-time code, or an offline username for cracked servers. No Microsoft password is ever requested.</p><button class="btn btn-primary" type="button" data-action="open-add-account">${icon("plus", 15)} Add your first account</button></div>`;

  return `<div class="view-head">
    <div><p class="eyebrow">ACCOUNTS</p><h1>Minecraft accounts</h1><p class="view-sub">Link Java and Bedrock accounts through Microsoft device sign-in, or add an offline username. Account tokens stay on the cloud runner.</p></div>
    <div class="view-head-actions"><button class="btn btn-primary" type="button" data-action="open-add-account">${icon("plus", 15)} Add account</button></div>
  </div>
  ${body}
  <div class="security-note">${icon("shield", 18)}<div><strong>Your Microsoft password never touches AFK Manager</strong><p>Microsoft sign-in uses a short one-time code that you enter on Microsoft's own page. Account tokens are stored only on your cloud runner and deleted when you remove the account.</p></div></div>`;
}

/* --------------------------------------------------------------------------
   Proxies view
   -------------------------------------------------------------------------- */

function proxyTestHtml(proxyId) {
  const test = state.proxyTests[proxyId];
  if (!test) return "";
  if (test.loading) return `<div class="waiting-row"><span class="spinner"></span><span>Testing SOCKS5 handshake…</span></div>`;
  if (test.ok) {
    return `<div class="probe-box">${icon("check", 15)}<div>Proxy reachable · ${esc(test.latencyMs)} ms · ${test.authRequired ? "username and password accepted" : "no authentication required"}</div></div>`;
  }
  return `<div class="inline-error">${esc(test.error || "Proxy test failed.")}</div>`;
}

function renderProxiesView() {
  const proxies = state.snapshot.proxies || [];
  const list = proxies.length
    ? `<div class="proxy-list">${proxies.map((proxy) => `<article class="proxy-card">
        <div class="proxy-head">
          <span class="proxy-icon">${icon("globe", 18)}</span>
          <div><h3>${esc(proxy.name)}</h3><span>${esc(proxy.host)}:${proxy.port}</span></div>
          <span class="badge badge-neutral">SOCKS5</span>
        </div>
        <div class="proxy-meta"><span>${icon("user", 13)} ${proxy.username ? esc(proxy.username) : "No username"}</span><span>${icon("lock", 13)} ${proxy.hasPassword ? "Password saved encrypted" : "No password"}</span></div>
        <div class="proxy-actions">
          <button class="btn btn-ghost btn-xs" type="button" data-action="test-proxy" data-proxy-id="${esc(proxy.id)}" ${state.proxyTests[proxy.id]?.loading ? "disabled" : ""}>${icon("zap", 13)} Test proxy</button>
          <button class="btn btn-danger-ghost btn-xs" type="button" data-action="delete-proxy" data-proxy-id="${esc(proxy.id)}">${icon("trash", 13)} Delete</button>
        </div>
        <div class="proxy-result" id="proxyResult-${esc(proxy.id)}">${proxyTestHtml(proxy.id)}</div>
      </article>`).join("")}</div>`
    : `<div class="empty-proxies"><strong>No proxies yet</strong>Add a SOCKS5 proxy on the right, then choose it as the default route for a Java server folder. Direct connections work without one.</div>`;

  return `<div class="view-head">
    <div><p class="eyebrow">PROXIES</p><h1>SOCKS5 proxies</h1><p class="view-sub">Route Java connections through a SOCKS5 proxy. Password support includes username/password authentication, and credentials are encrypted on the runner before they are saved.</p></div>
  </div>
  <div class="proxy-layout">
    <div>${list}</div>
    <form class="proxy-add-card form-stack" data-form="proxy" autocomplete="off">
      <div><h2>Add a proxy</h2><p>Used for Java connections on servers that select it. Proxies are not supported for Bedrock.</p></div>
      <label><span>Label <span class="muted" style="font-weight:400">(optional)</span></span><input type="text" name="name" maxlength="48" placeholder="e.g. US residential" autocomplete="off"></label>
      <div class="form-row narrow-right">
        <label>Host<input type="text" name="host" maxlength="255" placeholder="proxy.example.com" required spellcheck="false" autocomplete="off"></label>
        <label>Port<input type="number" name="port" min="1" max="65535" placeholder="1080" required></label>
      </div>
      <div class="form-row">
        <label><span>Username <span class="muted" style="font-weight:400">(optional)</span></span><input type="text" name="username" maxlength="128" autocomplete="off" spellcheck="false"></label>
        <label><span>Password <span class="muted" style="font-weight:400">(optional)</span></span><input type="password" name="password" maxlength="256" autocomplete="new-password"></label>
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon("plus", 15)} Add proxy</button>
      <p class="form-note">${icon("lock", 13)} Passwords are encrypted with AES-256-GCM on the runner and are never sent back to this page. SOCKS5 only.</p>
    </form>
  </div>`;
}

/* --------------------------------------------------------------------------
   Activity and settings views
   -------------------------------------------------------------------------- */

function renderActivityView() {
  const entries = state.snapshot.activity || [];
  return `<div class="view-head">
    <div><p class="eyebrow">ACTIVITY</p><h1>Session activity</h1><p class="view-sub">Connection events, reconnects, automation and account changes from your cloud runner — kept even while this dashboard is closed.</p></div>
    <div class="view-head-actions"><button class="btn btn-ghost btn-sm" type="button" data-action="reconnect-runner">${icon("refresh", 14)} Refresh</button></div>
  </div>
  <div class="inner-card activity-card">
    <div class="activity-card-head"><strong>${entries.length} recent ${entries.length === 1 ? "event" : "events"}</strong><span>Newest first · stored on the runner</span></div>
    ${entries.length
      ? `<div class="activity-timeline">${entries.map(activityRowHtml).join("")}</div>`
      : `<div class="activity-empty">No activity yet. Connections, reconnects, automation, account changes and setting updates appear here — even when they happen while this tab is closed.</div>`}
  </div>`;
}

function renderSettingsView() {
  const snap = state.snapshot;
  const runner = snap.runner || {};
  const limits = runner.limits || {};
  const supported = runner.supported || {};
  const user = state.user || {};
  const online = wsPillInfo();
  const wsLabel = state.wsStatus === "connected" ? "Connected" : state.wsStatus === "reconnecting" ? "Reconnecting…" : state.wsStatus === "connecting" ? "Connecting…" : state.wsStatus === "auth-error" ? "Sign-in rejected" : "Offline";
  const startedAt = runner.startedAt || state.runnerInfo?.startedAt;
  const uptime = startedAt ? fmtDuration((Date.now() - startedAt) / 1000) : "—";
  const java = supported.java || {};
  const bedrock = supported.bedrock || {};
  const origin = runnerOrigin();
  const endpoint = wsEndpoint();
  const localMode = state.mode === "local";

  return `<div class="view-head">
    <div><p class="eyebrow">SETTINGS</p><h1>Runner &amp; account</h1><p class="view-sub">Manage the cloud runner connection, your dashboard login and the limits on this runner.</p></div>
  </div>
  <div class="settings-grid">
    <section class="settings-card">
      <div class="card-head"><span class="card-icon">${icon("server", 18)}</span><div><h2>Cloud runner</h2><p>The runner owns every Minecraft connection, so bots stay online after this tab closes.</p></div></div>
      <div class="status-list">
        <div><span>WebSocket status</span><strong class="${state.wsStatus === "connected" ? "online" : "offline"}">${wsLabel}</strong></div>
        <div><span>Runner version</span><strong>v${esc(runner.version || state.runnerInfo?.version || "?")}</strong></div>
        <div><span>Uptime</span><strong>${uptime}</strong></div>
        <div><span>Runner origin</span><strong>${esc(origin || "Not set")}</strong></div>
        <div><span>Live endpoint</span><strong style="font-family:var(--font-mono);font-size:10.5px">${esc(endpoint || "Not set")}</strong></div>
      </div>
      <div>
        <div class="modal-section-label" style="margin-top:0">Runner URL</div>
        ${runnerUrlFormHtml("Save & connect")}
        <p class="waiting-note" style="margin-top:8px;text-align:center">Leave the field empty to use the same origin that serves this dashboard (${esc(origin || location.origin)}).${state.runnerUrl ? ` <button class="link-btn" type="button" data-action="reset-runner-url">Use same origin</button>` : ""}</p>
      </div>
      <div class="callout">${icon("cloud", 15)}<span>To keep bots online 24/7 when every device is off, host the <code>server/</code> folder on an always-on service or VPS, then paste its public URL above. This browser only stores the URL and your dashboard session.</span></div>
    </section>

    <section class="settings-card">
      <div class="card-head"><span class="card-icon">${icon("user", 18)}</span><div><h2>Dashboard account</h2><p>Your login for this dashboard. Minecraft accounts are managed separately on the runner.</p></div></div>
      <div class="status-list">
        <div><span>Signed in as</span><strong>${esc(user.email || "Local preview")}</strong></div>
        <div><span>Sign-in method</span><strong>${localMode ? "Local preview (no email)" : "Supabase email &amp; password"}</strong></div>
        <div><span>User ID</span><strong style="font-family:var(--font-mono);font-size:10.5px">${esc(String(user.id || "").slice(0, 22))}${String(user.id || "").length > 22 ? "…" : ""}</strong></div>
      </div>
      ${localMode ? `<div class="callout">${icon("info", 15)}<span>Local preview skips email sign-in so you can test the runner. Data stays under this runner only. Set a Supabase project and disable local auth before sharing the runner with other people.</span></div>` : ""}
      <div class="inline-actions">
        <button class="btn btn-danger-ghost btn-sm" type="button" data-action="sign-out">${icon("logout", 14)} Sign out</button>
      </div>
      <div class="callout">${icon("shield", 15)}<span>Signing out only closes this dashboard. Bots that are online keep running on the runner until you disconnect them.</span></div>
    </section>

    <section class="settings-card">
      <div class="card-head"><span class="card-icon">${icon("zap", 18)}</span><div><h2>Runner limits</h2><p>Limits protect the runner from overloading. They are set with environment variables on the host.</p></div></div>
      <div class="status-list">
        <div><span>Online connections</span><strong>${limits.maxConnections ?? "—"}</strong></div>
        <div><span>Accounts per user</span><strong>${limits.maxAccounts ?? "—"}</strong></div>
        <div><span>Server folders per user</span><strong>${limits.maxServers ?? "—"}</strong></div>
        <div><span>Proxies per user</span><strong>${limits.maxProxies ?? "—"}</strong></div>
        <div><span>Java versions</span><strong>${esc(java.oldest || "—")} – ${esc(java.latest || "—")}</strong></div>
        <div><span>Bedrock versions</span><strong>up to ${esc(bedrock.latest || "—")}</strong></div>
      </div>
      <p class="waiting-note">Java servers can auto-detect the version when you leave the folder on Latest. Bedrock folders use the latest supported Bedrock version.</p>
    </section>

    <section class="settings-card">
      <div class="card-head"><span class="card-icon">${icon("shield", 18)}</span><div><h2>Data &amp; privacy</h2><p>What is stored on the runner and what never leaves it.</p></div></div>
      <div class="info-list">
        <p><strong>Microsoft tokens</strong> are cached in the runner's data folder. AFK Manager never sees your Microsoft password, and removing an account deletes its cached tokens.</p>
        <p><strong>Proxy passwords</strong> are encrypted with AES-256-GCM before they are written to disk and are never sent back to the browser.</p>
        <p><strong>Chat history and activity</strong> are stored on the runner so you can read them after closing this tab. They belong to your dashboard account only.</p>
        <p><strong>Sessions stay online</strong> because the runner keeps the Minecraft connection open — not because of anything running in this browser.</p>
      </div>
      <div class="endpoint-box">Open-source runner · self-host for full control of data</div>
    </section>
  </div>`;
}

/* --------------------------------------------------------------------------
   Modals
   -------------------------------------------------------------------------- */

function renderModal() {
  const root = $("modalRoot");
  if (!root) return;
  if (!state.modal) {
    root.innerHTML = "";
    document.body.classList.remove("modal-open");
    return;
  }
  let html = "";
  switch (state.modal.type) {
    case "auth": html = authModalHtml(); break;
    case "add-account": html = addAccountModalHtml(); break;
    case "server": html = serverModalHtml(); break;
    case "confirm": html = confirmModalHtml(); break;
    default: state.modal = null; renderModal(); return;
  }
  root.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop">${html}</div>`;
  document.body.classList.add("modal-open");
}

function closeModal(force = false) {
  const modal = state.modal;
  if (!modal) return;
  if (!force && modal.type === "add-account" && state.pendingAuthId) {
    const authId = state.pendingAuthId;
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      try {
        state.ws.send(JSON.stringify({ type: "account:auth-cancel", reqId: `req_${++state.reqSeq}`, authId }));
      } catch {}
    }
  }
  state.modal = null;
  state.pendingAuthId = null;
  renderModal();
}

function openConfirm({ title, message, confirmLabel = "Confirm", danger = true, onConfirm }) {
  state.modal = { type: "confirm", title, message, confirmLabel, danger, onConfirm, busy: false, error: "" };
  renderModal();
}

function authModalHtml() {
  const m = state.modal;
  const info = state.runnerInfo;
  const online = Boolean(info?.online);
  const canLocal = online && Boolean(info?.localAuth);
  const isSignup = m.mode === "signup";
  const runnerSub = online
    ? `v${esc(info.version || "?")} · ${esc(runnerOrigin() || "")}`
    : info?.checking ? "Checking…" : "Not reachable";
  return `<div class="modal auth-modal" role="dialog" aria-modal="true" aria-label="${isSignup ? "Create your account" : "Sign in"}">
    <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Close">${icon("x", 18)}</button>
    <div class="modal-body">
      <div class="auth-brand"><span class="brand-mark">${brandMarkSvg()}</span><b>AFK Manager</b><span class="tag">CLOUD</span></div>
      <h2 class="auth-heading">${isSignup ? "Create your account" : "Welcome back"}</h2>
      <p class="auth-sub">${isSignup ? "One free account keeps your bots online from any device." : "Sign in to open your cloud dashboard."}</p>
      <form class="form-stack" data-form="auth" id="authForm" novalidate>
        <label>Email<input type="email" name="email" autocomplete="email" placeholder="you@example.com" value="${esc(m.email || "")}" required></label>
        <label>Password<input type="password" name="password" autocomplete="${isSignup ? "new-password" : "current-password"}" placeholder="At least 6 characters" minlength="6" required></label>
        ${m.error ? `<div class="form-error">${esc(m.error)}</div>` : ""}
        <button class="btn btn-primary btn-block ${m.busy ? "loading" : ""}" type="submit" ${m.busy ? "disabled" : ""}>${isSignup ? "Create account" : "Sign in"}</button>
      </form>
      <div class="auth-message ${m.message?.kind || ""}">${esc(m.message?.text || "")}</div>
      <div class="auth-divider">or</div>
      <button class="btn btn-ghost btn-block" type="button" data-action="local-preview" ${canLocal ? "" : "disabled"}>${icon("terminal", 15)} Continue with local preview</button>
      <p class="waiting-note" style="margin-top:8px;text-align:center">${online ? (info.localAuth ? "Local preview skips email sign-in on this runner. Data stays on this runner only." : "Local preview is disabled on this runner. Sign in with email.") : "The cloud runner is not reachable yet. Local preview and bots need it — start the runner or set its URL."}</p>
      <div class="runner-mini ${online ? "online" : ""}"><span class="runner-dot"></span><div><strong>${online ? "Cloud runner online" : info?.checking ? "Checking cloud runner…" : "Cloud runner offline"}</strong><small>${esc(runnerSub)}</small></div><button class="icon-btn" type="button" data-action="retry-health" title="Check again" aria-label="Check runner again">${icon("refresh", 15)}</button></div>
      <div class="auth-toggle"><span class="muted">${isSignup ? "Already have an account?" : "New to AFK Manager?"}</span> <button class="link-btn" type="button" data-action="toggle-auth-mode" data-mode="${isSignup ? "signin" : "signup"}">${isSignup ? "Sign in" : "Create one"}</button></div>
      <div class="auth-perks"><span>Tab can close</span><span>Java &amp; Bedrock</span><span>No passwords</span></div>
    </div>
  </div>`;
}

function openAddAccount(opts = {}) {
  if (!state.snapshot) {
    toast("Connect to the cloud runner first.", "error");
    return;
  }
  const server = opts.assignServerId ? serverById(opts.assignServerId) : null;
  const kind = server && server.edition === "bedrock" ? "bedrock" : opts.kind === "offline" ? "offline" : "java";
  state.pendingAuthId = null;
  state.modal = {
    type: "add-account",
    step: "choose",
    kind,
    name: "",
    username: "",
    relinkAccountId: null,
    assignServerId: server ? server.id : null,
    error: "",
    busy: false
  };
  renderModal();
  setTimeout(() => {
    const input = document.querySelector("#addAccountForm input[name='name'], #addAccountForm input[name='username']");
    if (input) input.focus();
  }, 60);
}

function addAccountModalHtml() {
  const m = state.modal;
  const server = m.assignServerId ? serverById(m.assignServerId) : null;
  const pending = state.pendingAuthId ? (state.snapshot?.pendingAuths || []).find((item) => item.id === state.pendingAuthId) : null;

  if (m.step === "auth") {
    const kindName = m.kind === "bedrock" ? "Bedrock" : "Java Edition";
    const code = pending?.code;
    const isError = pending?.status === "error";
    const showRetry = !pending || isError;
    return `<div class="modal" role="dialog" aria-modal="true" aria-label="Microsoft sign-in">
      <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Close">${icon("x", 18)}</button>
      <div class="modal-head"><p class="eyebrow" style="margin-bottom:8px">MICROSOFT SIGN-IN</p><h2>${m.relinkAccountId ? "Refresh Microsoft sign-in" : "Finish Microsoft sign-in"}</h2><p>${m.relinkAccountId ? `Sign in again with the Microsoft account for ${esc(m.name)}.` : `Sign in with the Microsoft account that owns Minecraft ${kindName}.`} Enter the one-time code on Microsoft's page — this dialog updates by itself.</p></div>
      <div class="modal-body">
        <div class="auth-wait">
          ${code ? `<div class="code-box"><div><div class="modal-section-label" style="margin:0 0 5px">ONE-TIME CODE</div><div class="code-value">${esc(code)}</div></div><div class="code-actions"><button class="btn btn-ghost btn-sm" type="button" data-action="copy" data-copy="${esc(code)}">${icon("copy", 14)} Copy</button></div></div>
          <a class="ms-button" href="${esc(pending.verificationUri || "https://www.microsoft.com/link")}" target="_blank" rel="noopener">${icon("external", 16)} Open Microsoft sign-in page</a>` : ""}
          ${isError ? `<div class="form-error">${esc(pending.error || "Microsoft sign-in failed. Try again with a new code.")}</div>` : `<div class="waiting-row"><span class="spinner"></span><span>${code ? "Waiting for you to finish on Microsoft…" : "Requesting a one-time code from Microsoft…"}</span></div>`}
          ${m.error && !pending ? `<div class="form-error">${esc(m.error)}</div>` : ""}
          <p class="waiting-note">${pending?.expiresAt ? `Code expires at ${esc(fmtTime(pending.expiresAt))}. ` : ""}Do not share this code. AFK Manager never asks for your Microsoft password.${server ? ` The new account will be added to <strong>${esc(server.name)}</strong>.` : ""}</p>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" type="button" data-action="close-modal">Cancel</button>
        ${showRetry ? `<button class="btn btn-primary" type="button" data-action="retry-auth">${isError ? "Try again" : "Get a new code"}</button>` : ""}
      </div>
    </div>`;
  }

  const blockedJava = server && server.edition === "bedrock";
  const blockedBedrock = server && server.edition === "java";
  const kindCard = (kind, title, desc, iconName, blocked) => `<button class="type-card ${m.kind === kind ? "selected" : ""}" type="button" data-action="choose-account-type" data-kind="${kind}" ${blocked ? "disabled" : ""}><span class="type-icon">${icon(iconName, 16)}</span><div><strong>${title}</strong><small>${desc}</small></div></button>`;
  const isOffline = m.kind === "offline";
  const label = `<span>Account label <span class="muted" style="font-weight:400">(optional)</span></span>`;
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Add account">
    <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Close">${icon("x", 18)}</button>
    <div class="modal-head"><p class="eyebrow" style="margin-bottom:8px">ADD ACCOUNT</p><h2>Connect a Minecraft account</h2><p>Choose how this account signs in. Microsoft logins use a one-time code on Microsoft's own page — no password is ever entered here.</p></div>
    <div class="modal-body">
      <div class="type-grid">
        ${kindCard("java", "Java Edition", "Microsoft sign-in · 1.8.8 to latest", "monitor", blockedJava)}
        ${kindCard("bedrock", "Bedrock Edition", "Microsoft sign-in · Windows, console, mobile", "gamepad", blockedBedrock)}
        ${kindCard("offline", "Offline / cracked", "Username only · no Microsoft login", "user", false)}
      </div>
      ${server ? `<div class="callout" style="margin-top:13px">${icon("folder", 15)}<span>This account will be added to <strong>${esc(server.name)}</strong> (${editionLabel(server.edition)}) and ready to connect.</span></div>` : ""}
      ${m.error ? `<div class="form-error" style="margin-top:13px">${esc(m.error)}</div>` : ""}
      <form class="account-form" id="addAccountForm" data-form="add-account">
        ${isOffline ? `<label>In-game username<input type="text" name="username" data-modal-field="username" maxlength="16" placeholder="Steve" value="${esc(m.username || "")}" autocomplete="off" spellcheck="false" required></label>
        <label>${label}<input type="text" name="name" data-modal-field="name" maxlength="48" placeholder="Defaults to the username" value="${esc(m.name || "")}" autocomplete="off"></label>
        <p class="form-hint">${icon("info", 13)} Offline accounts do not verify with Mojang. Use them only on servers that allow cracked or offline mode.</p>` : `<label>${label}<input type="text" name="name" data-modal-field="name" maxlength="48" placeholder="e.g. Main ${m.kind === "bedrock" ? "Bedrock" : "Java"} account" value="${esc(m.name || "")}" autocomplete="off"></label>
        <p class="form-hint">${icon("info", 13)} The in-game username is detected from Microsoft after sign-in. You will get a short one-time code to enter on Microsoft's site.</p>`}
        <button class="btn btn-primary btn-block ${m.busy ? "loading" : ""}" type="submit" ${m.busy ? "disabled" : ""}>${isOffline ? `${icon("plus", 15)} Add offline account` : `${icon("key", 15)} Get Microsoft sign-in code`}</button>
      </form>
      <p class="waiting-note" style="margin-top:12px">${icon("shield", 12)} Tokens stay on your cloud runner. Remove the account at any time to delete its cached sign-in.</p>
    </div>
  </div>`;
}

function compatibleAccounts(edition) {
  const accounts = state.snapshot?.accounts || [];
  if (edition === "bedrock") return accounts.filter((account) => ["bedrock", "offline"].includes(account.type));
  return accounts.filter((account) => ["java", "offline"].includes(account.type));
}

function openServerModal(serverId = null, opts = {}) {
  if (!state.snapshot) {
    toast("Connect to the cloud runner first.", "error");
    return;
  }
  const server = serverId ? serverById(serverId) : null;
  if (serverId && !server) {
    toast("That server folder no longer exists.", "error");
    return;
  }
  const edition = server?.edition || "java";
  const accounts = compatibleAccounts(edition);
  let accountIds = server ? (server.accountIds || []).filter((id) => accounts.some((account) => account.id === id)) : [];
  if (!server) {
    if (opts.accountId && accounts.some((account) => account.id === opts.accountId)) accountIds = [opts.accountId];
    else if (accounts.length === 1) accountIds = [accounts[0].id];
  }
  state.modal = {
    type: "server",
    serverId: server?.id || null,
    name: server?.name || "",
    address: server?.address || "",
    port: server?.port ? String(server.port) : "",
    edition,
    version: server?.version || "auto",
    accountIds,
    proxyId: server?.defaultProxyId || "",
    connectAfter: true,
    error: "",
    busy: false,
    probe: null,
    probing: false
  };
  renderModal();
  setTimeout(() => {
    const input = document.querySelector("#serverForm input[name='name'], #serverForm input[name='address']");
    if (input) input.focus();
  }, 60);
}

function serverModalHtml() {
  const m = state.modal;
  const editing = Boolean(m.serverId);
  const server = editing ? serverById(m.serverId) : null;
  const snap = state.snapshot;
  const supported = snap.runner?.supported?.[m.edition] || { versions: [] };
  const versions = Array.isArray(supported.versions) ? supported.versions : [];
  const list = [];
  if (m.version !== "auto" && !versions.includes(m.version)) list.push(m.version);
  list.push(...versions);
  const versionOptions = `<option value="auto" ${m.version === "auto" ? "selected" : ""}>${m.edition === "java" ? "Latest (auto-detect)" : "Latest supported"}</option>` + list.map((version) => `<option value="${esc(version)}" ${m.version === version ? "selected" : ""}>${esc(version)}${version === supported.latest ? " (latest)" : ""}</option>`).join("");
  const accounts = compatibleAccounts(m.edition);
  const proxies = snap.proxies || [];
  const selected = new Set(m.accountIds || []);
  const picker = accounts.length
    ? `<div class="account-picker">${accounts.map((account) => `<label class="account-check"><input type="checkbox" data-account-check value="${esc(account.id)}" ${selected.has(account.id) ? "checked" : ""}><span><strong>${esc(account.name)}</strong><small>${typeLabel(account.type)} · ${esc(account.username)}</small></span></label>`).join("")}</div>`
    : `<div class="picker-empty">No compatible accounts yet. Add a ${m.edition === "bedrock" ? "Bedrock or offline" : "Java or offline"} account from Accounts first, then edit this folder to assign it.</div>`;

  let probeHtml = "";
  if (m.probe?.error) {
    probeHtml = `<div class="probe-box error" style="margin-top:9px">${icon("alert", 15)}<div>${esc(m.probe.error)}</div></div>`;
  } else if (m.probe) {
    const p = m.probe;
    const bits = [];
    if (p.reportedVersion) bits.push(`Server ${p.reportedVersion}`);
    if (p.supportedVersion) bits.push(`supported ${p.supportedVersion}`);
    if (p.players && p.players.online != null) bits.push(`${p.players.online}/${p.players.max ?? "?"} players`);
    if (Number.isFinite(p.latency)) bits.push(`${Math.round(p.latency)} ms`);
    const using = m.version === "auto" ? p.supportedVersion || "latest" : m.version;
    probeHtml = `<div class="probe-box" style="margin-top:9px">${icon("check", 15)}<div><strong>${esc(p.motd || "Server reachable")}</strong><br>${esc(bits.join(" · ") || "Connection detected")}${p.supportedVersion ? ` · will use ${esc(using)}` : ""}</div></div>`;
  }

  const javaOnly = m.edition === "java";
  return `<div class="modal wide" role="dialog" aria-modal="true" aria-label="${editing ? "Edit server" : "Add server"}">
    <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Close">${icon("x", 18)}</button>
    <div class="modal-head"><p class="eyebrow" style="margin-bottom:8px">SERVER FOLDER</p><h2>${editing ? `Edit ${esc(server?.name || "server")}` : "Add a Minecraft server"}</h2><p>Use the same host and port as your game client. Accounts in one folder each get their own bot, chat, inventory and settings.</p></div>
    <div class="modal-body">
      <form class="server-form-grid" id="serverForm" data-form="server" novalidate>
        <label>Folder name<input type="text" name="name" data-modal-field="name" maxlength="48" placeholder="e.g. Hypixel SkyBlock" value="${esc(m.name || "")}" autocomplete="off"></label>
        <div>
          <label>Server address<input type="text" name="address" data-modal-field="address" maxlength="255" list="serverSuggestions" placeholder="play.example.com" value="${esc(m.address || "")}" autocomplete="off" spellcheck="false" required></label>
          <div class="suggestions"><small>Popular</small>${POPULAR_SERVERS.map((item) => `<button class="suggestion-chip" type="button" data-action="suggest-server" data-address="${esc(item.address)}" data-name="${esc(item.name)}">${esc(item.name)}</button>`).join("")}</div>
          <datalist id="serverSuggestions">${POPULAR_SERVERS.map((item) => `<option value="${esc(item.address)}">${esc(item.name)}</option>`).join("")}</datalist>
        </div>
        <label>Edition<select name="edition" data-modal-field="edition"><option value="java" ${m.edition === "java" ? "selected" : ""}>Java Edition</option><option value="bedrock" ${m.edition === "bedrock" ? "selected" : ""}>Bedrock Edition</option></select></label>
        <label>Port<input type="number" name="port" data-modal-field="port" min="1" max="65535" placeholder="${m.edition === "java" ? "25565 (default)" : "19132 (default)"}" value="${esc(m.port || "")}"></label>
        <div class="span-2">
          ${javaOnly
            ? `<div class="field-with-button"><label>Version<select name="version" data-modal-field="version">${versionOptions}</select></label><button class="btn btn-ghost" type="button" data-action="probe-server" ${m.probing ? "disabled" : ""}>${icon("search", 14)} ${m.probing ? "Checking…" : "Detect"}</button></div>`
            : `<label>Version<select name="version" data-modal-field="version">${versionOptions}</select></label>`}
          ${probeHtml}
          <p class="form-hint" style="margin-top:6px">${javaOnly ? "Leave on Latest to let the runner detect the server version when it connects, or press Detect to check it now." : "Bedrock folders connect with the latest supported Bedrock version."}</p>
        </div>
        <div class="span-2">
          <div class="modal-section-label" style="margin-top:2px">Accounts in this folder</div>
          ${picker}
          <p class="picker-note">${accounts.length ? `Each selected account runs as its own bot with separate chat, inventory, stats and settings. ${javaOnly ? "Only Java and offline accounts can join a Java server." : "Only Bedrock and offline accounts can join a Bedrock server."}` : "You can also save an empty folder and add accounts later."}</p>
        </div>
        ${javaOnly ? `<label class="span-2">Default proxy<select name="proxyId" data-modal-field="proxyId"><option value="">Direct connection (no proxy)</option>${proxies.map((proxy) => `<option value="${esc(proxy.id)}" ${m.proxyId === proxy.id ? "selected" : ""}>${esc(proxy.name)} · ${esc(proxy.host)}:${proxy.port}</option>`).join("")}</select></label>${proxies.length ? "" : `<p class="picker-note" style="grid-column:1/-1;margin-top:-6px">Add a SOCKS5 proxy on the Proxies page to route Java connections through one.</p>`}` : ""}
        ${!editing ? `<label class="check-row" style="grid-column:1/-1"><input type="checkbox" data-modal-field="connectAfter" ${m.connectAfter ? "checked" : ""}><span>Connect selected accounts right after saving</span></label>` : ""}
        ${m.error ? `<div class="form-error" style="grid-column:1/-1">${esc(m.error)}</div>` : ""}
      </form>
    </div>
    <div class="modal-foot">
      ${editing ? `<button class="btn btn-danger-ghost left" type="button" data-action="delete-server" data-server-id="${esc(server.id)}" ${m.busy ? "disabled" : ""}>${icon("trash", 14)} Delete server</button>` : ""}
      <button class="btn btn-ghost" type="button" data-action="close-modal" ${m.busy ? "disabled" : ""}>Cancel</button>
      <button class="btn btn-primary ${m.busy ? "loading" : ""}" type="submit" form="serverForm" ${m.busy ? "disabled" : ""}>${editing ? "Save changes" : "Add server"}</button>
    </div>
  </div>`;
}

function confirmModalHtml() {
  const m = state.modal;
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(m.title)}">
    <button class="icon-btn modal-close" type="button" data-action="close-modal" aria-label="Close" ${m.busy ? "disabled" : ""}>${icon("x", 18)}</button>
    <div class="modal-head"><h2>${esc(m.title)}</h2></div>
    <div class="modal-body"><div class="confirm-content"><div class="confirm-icon">${icon("alert", 20)}</div><p>${m.message}</p>${m.error ? `<div class="form-error">${esc(m.error)}</div>` : ""}</div></div>
    <div class="modal-foot">
      <button class="btn btn-ghost" type="button" data-action="close-modal" ${m.busy ? "disabled" : ""}>Cancel</button>
      <button class="btn ${m.danger ? "btn-danger" : "btn-primary"} ${m.busy ? "loading" : ""}" type="button" data-action="confirm-ok" ${m.busy ? "disabled" : ""}>${esc(m.confirmLabel)}</button>
    </div>
  </div>`;
}

/* --------------------------------------------------------------------------
   Actions
   -------------------------------------------------------------------------- */

async function runAction(fn) {
  try {
    await fn();
  } catch (error) {
    toast(error?.message || "Something went wrong. Try again.", "error");
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    area.remove();
    return ok;
  }
}

async function startRelinkAccount(accountId) {
  const account = accountById(accountId);
  if (!account || !state.snapshot) return;
  try {
    const result = await request("account:auth-start", { kind: account.type, name: account.name, relinkAccountId: account.id });
    state.pendingAuthId = result.authId;
    state.modal = {
      type: "add-account",
      step: "auth",
      kind: account.type,
      name: account.name,
      username: "",
      relinkAccountId: account.id,
      assignServerId: null,
      error: "",
      busy: false
    };
    renderModal();
  } catch (error) {
    toast(error?.message || "Could not start Microsoft sign-in.", "error");
  }
}

async function retryAuthFlow() {
  const modal = state.modal;
  if (!modal || modal.type !== "add-account") return;
  const oldId = state.pendingAuthId;
  state.pendingAuthId = null;
  if (oldId) {
    try { await request("account:auth-cancel", { authId: oldId }); } catch {}
  }
  if (modal.relinkAccountId) {
    const accountId = modal.relinkAccountId;
    closeModal(true);
    startRelinkAccount(accountId);
    return;
  }
  modal.step = "choose";
  modal.error = "";
  modal.busy = false;
  renderModal();
}

async function submitAddAccount(form) {
  const m = state.modal;
  if (!m || m.type !== "add-account" || m.busy) return;
  m.error = "";
  if (m.kind === "offline") {
    const username = String(form.username?.value || "").trim();
    const label = String(form.name?.value || "").trim();
    m.username = username;
    m.name = label;
    if (!/^[A-Za-z0-9_]{1,16}$/.test(username)) {
      m.error = "Use 1 to 16 letters, numbers or underscores for the offline username.";
      renderModal();
      return;
    }
    m.busy = true;
    renderModal();
    const target = m.assignServerId ? serverById(m.assignServerId) : null;
    try {
      await request("account:create-offline", { name: label, username, assignServerId: m.assignServerId || undefined });
      closeModal(true);
      toast(`Offline account added${target ? ` to ${target.name}` : ""}.`, "success");
    } catch (error) {
      if (state.modal === m) {
        m.busy = false;
        m.error = error?.message || "Could not add the offline account.";
        renderModal();
      } else {
        toast(error?.message || "Could not add the offline account.", "error");
      }
    }
    return;
  }

  const label = String(form.name?.value || "").trim();
  m.name = label;
  m.busy = true;
  renderModal();
  const beforeCount = state.snapshot?.accounts?.length || 0;
  try {
    const result = await request("account:auth-start", { kind: m.kind, name: label, assignServerId: m.assignServerId || undefined });
    if (state.modal !== m) return;
    const latestPending = (state.snapshot?.pendingAuths || []).some((item) => item.id === result.authId);
    const latestCount = state.snapshot?.accounts?.length || 0;
    if (!latestPending && latestCount > beforeCount) {
      const target = m.assignServerId ? serverById(m.assignServerId) : null;
      closeModal(true);
      toast(`Microsoft account linked${target ? ` and added to ${target.name}` : ""}.`, "success");
      return;
    }
    state.pendingAuthId = result.authId;
    m.step = "auth";
    m.busy = false;
    m.error = "";
    renderModal();
  } catch (error) {
    if (state.modal === m) {
      m.busy = false;
      m.error = error?.message || "Could not start Microsoft sign-in.";
      renderModal();
    } else {
      toast(error?.message || "Could not start Microsoft sign-in.", "error");
    }
  }
}

async function probeServer() {
  const m = state.modal;
  if (!m || m.type !== "server" || m.probing) return;
  if (m.edition !== "java") {
    toast("Automatic detection is for Java servers. Bedrock uses the latest supported version.", "info");
    return;
  }
  const address = String(m.address || "").trim();
  if (!address) {
    m.error = "Enter the server address first.";
    renderModal();
    return;
  }
  let port = null;
  if (String(m.port || "").trim()) {
    port = Number(m.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      m.error = "Port must be a whole number from 1 to 65535.";
      renderModal();
      return;
    }
  }
  m.probing = true;
  m.error = "";
  m.probe = null;
  renderModal();
  try {
    const result = await request("server:probe", { address, port, edition: m.edition, version: m.version }, 30000);
    if (state.modal !== m) return;
    m.probing = false;
    m.probe = result;
    renderModal();
  } catch (error) {
    if (state.modal !== m) return;
    m.probing = false;
    m.probe = { error: error?.message || "Could not reach that server." };
    renderModal();
  }
}

async function submitServerForm(form) {
  const m = state.modal;
  if (!m || m.type !== "server" || m.busy) return;
  const editing = Boolean(m.serverId);
  const name = String(form.name?.value || "").trim();
  const address = String(form.address?.value || "").trim();
  const portRaw = String(form.port?.value || "").trim();
  m.name = name;
  m.address = address;
  m.port = portRaw;
  m.error = "";
  if (!address) {
    m.error = "Enter the server address, for example play.example.com.";
    renderModal();
    return;
  }
  let port = null;
  if (portRaw) {
    port = Number(portRaw);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      m.error = "Port must be a whole number from 1 to 65535.";
      renderModal();
      return;
    }
  }
  const allowed = new Set(compatibleAccounts(m.edition).map((account) => account.id));
  const accountIds = (m.accountIds || []).filter((id) => allowed.has(id));
  const proxyId = m.edition === "java" && m.proxyId ? m.proxyId : null;
  m.busy = true;
  renderModal();
  try {
    if (editing) {
      const result = await request("server:update", { serverId: m.serverId, name, address, port, edition: m.edition, version: m.version, accountIds, defaultProxyId: proxyId });
      closeModal(true);
      toast("Server updated.", "success");
      if (result?.errors?.length) toast(`${result.errors.length} connection${result.errors.length === 1 ? "" : "s"} could not restart: ${result.errors[0]}`, "error");
      renderApp();
    } else {
      const result = await request("server:create", {
        name,
        address,
        port,
        edition: m.edition,
        version: m.version,
        accountIds,
        proxyId,
        connect: Boolean(m.connectAfter && accountIds.length)
      }, 30000);
      closeModal(true);
      const server = result?.server;
      const connected = Number(result?.connected) || 0;
      const errors = result?.errors || [];
      if (!server) throw new Error("The runner did not return the new server.");
      if (connected > 0) {
        toast(`${server.name} added. Connecting ${connected} ${connected === 1 ? "account" : "accounts"} — the tab can close now.`, "success");
      } else {
        toast(`${server.name} added.`, "success");
      }
      if (errors.length) toast(`${errors.length} connection${errors.length === 1 ? "" : "s"} failed: ${errors[0]}`, "error");
      const targetId = (server.accountIds || [])[0] || accountIds[0] || "";
      const hash = targetId
        ? `#/server/${encodeURIComponent(server.id)}/${encodeURIComponent(targetId)}/console`
        : `#/server/${encodeURIComponent(server.id)}`;
      if (location.hash === hash) renderApp();
      else location.hash = hash;
    }
  } catch (error) {
    if (state.modal === m) {
      m.busy = false;
      m.error = error?.message || "Could not save the server.";
      renderModal();
    } else {
      toast(error?.message || "Could not save the server.", "error");
    }
  }
}

async function submitProxyForm(form) {
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim();
  const host = String(data.get("host") || "").trim();
  const port = Number(data.get("port"));
  const username = String(data.get("username") || "").trim();
  const password = String(data.get("password") || "");
  if (!host) throw new Error("Enter the proxy host.");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Enter a valid proxy port from 1 to 65535.");
  await request("proxy:create", { name, host, port, username, password });
  toast("Proxy added.", "success");
}

async function submitChatForm(form) {
  const serverId = form.dataset.serverId;
  const accountId = form.dataset.accountId;
  const input = form.querySelector("input[name='message']");
  const button = form.querySelector("button[type='submit']");
  const message = String(input?.value || "").trim();
  if (!message) return;
  await withBusy(button, async () => {
    await request("bot:chat", { serverId, accountId, message });
    if (input?.isConnected) {
      input.value = "";
      input.focus();
    }
  });
}

function applyRunnerUrl(next) {
  state.runnerUrl = next;
  try {
    if (next) localStorage.setItem(RUNNER_URL_KEY, next);
    else localStorage.removeItem(RUNNER_URL_KEY);
  } catch {}
  clearTimeout(state.reconnectTimer);
  clearTimeout(state.healthTimer);
  state.reconnectTimer = null;
  state.healthTimer = null;
  detachSocket();
  if (!state.user) {
    refreshRunnerHealth({ silent: true }).then(() => { if (state.modal?.type === "auth") renderModal(); });
    toast("Runner URL saved.", "success");
    return;
  }
  rejectPending("Runner URL changed.");
  state.snapshot = null;
  state.proxyTests = {};
  state.settingsDrafts = {};
  state.dirtyBots = new Set();
  state.pending.clear();
  state.runnerInfo = null;
  state.wsStatus = "idle";
  state.wsError = "";
  state.reconnectAttempt = 0;
  state.wsDesired = true;
  state.route = { view: "overview" };
  try { history.replaceState(null, "", "#/overview"); } catch {}
  renderApp();
  refreshRunnerHealth().then((info) => {
    if (!state.user) return;
    if (info.online) {
      toast(next ? `Connected to runner ${next}.` : "Using the runner that serves this page.", "info");
      connectRunner();
    } else {
      state.wsStatus = "offline";
      renderApp();
      scheduleHealthRetry();
    }
  });
}

function submitRunnerUrl(form) {
  let next;
  try {
    next = normalizeRunnerUrl(form.runnerUrl?.value || "");
  } catch (error) {
    toast(error?.message || "Enter a valid runner URL.", "error");
    return;
  }
  applyRunnerUrl(next);
}

async function saveBotSettings(serverId, accountId) {
  const bot = getBot(serverId, accountId);
  if (!bot) {
    toast("Bot not found. Refresh and try again.", "error");
    return;
  }
  const botId = bot.botId;
  const draft = state.settingsDrafts[botId] || settingsFor(bot);
  const settings = normalizeDraftSettings(draft);
  try {
    await request("bot:settings", { serverId, accountId, settings });
    delete state.settingsDrafts[botId];
    state.dirtyBots.delete(botId);
    if (state.snapshot?.bots?.[botId]) state.snapshot.bots[botId].settings = settings;
    toast("Settings saved. They apply live.", "success");
    renderApp();
  } catch (error) {
    toast(error?.message || "Could not save settings.", "error");
  }
}

function discardSettings(serverId, accountId) {
  const bot = getBot(serverId, accountId);
  if (!bot) return;
  delete state.settingsDrafts[bot.botId];
  state.dirtyBots.delete(bot.botId);
  renderView();
}

function addScheduleRow(serverId, accountId) {
  const bot = getBot(serverId, accountId);
  if (!bot) return;
  const draft = getSettingsDraft(bot);
  if (!Array.isArray(draft.schedule)) draft.schedule = [];
  draft.schedule.push({
    id: `cmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    command: "",
    intervalSec: 60,
    enabled: true
  });
  markBotDirty(bot.botId);
  renderView();
  setTimeout(() => {
    const inputs = document.querySelectorAll('.schedule-row input[data-field="command"]');
    inputs[inputs.length - 1]?.focus();
  }, 40);
}

function removeScheduleRow(serverId, accountId, scheduleId) {
  const bot = getBot(serverId, accountId);
  if (!bot) return;
  const draft = getSettingsDraft(bot);
  draft.schedule = (draft.schedule || []).filter((item) => item.id !== scheduleId);
  markBotDirty(bot.botId);
  renderView();
}

async function toggleBot(el) {
  const serverId = el.dataset.serverId;
  const accountId = el.dataset.accountId;
  const bot = getBot(serverId, accountId);
  const active = botActive(bot);
  await withBusy(el, async () => {
    if (active) {
      await request("bot:disconnect", { serverId, accountId });
      toast("Disconnected. The bot is offline until you connect it again.", "info");
    } else {
      await request("bot:connect", { serverId, accountId });
      toast("Connecting in the cloud. You can close this tab now.", "success");
    }
  });
  updateChromeOnly();
}

async function serverConnectAll(el) {
  const serverId = el.dataset.serverId;
  await withBusy(el, async () => {
    const result = await request("server:connect-all", { serverId });
    const started = result?.started?.length || 0;
    const errors = result?.errors || [];
    if (started > 0) toast(`Connecting ${started} ${started === 1 ? "account" : "accounts"}. Close the tab whenever you like.`, "success");
    if (errors.length) toast(`${errors.length} connection${errors.length === 1 ? "" : "s"} failed: ${errors[0]}`, "error");
    if (!started && !errors.length) toast("No accounts to connect in this folder.", "info");
  });
  updateChromeOnly();
}

async function serverDisconnectAll(el) {
  const serverId = el.dataset.serverId;
  await withBusy(el, async () => {
    const result = await request("server:disconnect-all", { serverId });
    const count = Number(result?.disconnected) || 0;
    toast(count > 0 ? `Disconnected ${count} ${count === 1 ? "bot" : "bots"}.` : "No active bots in this folder.", "info");
  });
  updateChromeOnly();
}

async function connectFirstBot() {
  const first = Object.values(state.snapshot?.bots || {}).find((bot) => !botActive(bot));
  if (!first) {
    toast("Every configured bot is already active.", "info");
    return;
  }
  location.hash = `#/server/${encodeURIComponent(first.serverId)}/${encodeURIComponent(first.accountId)}/console`;
  await runAction(async () => {
    await request("bot:connect", { serverId: first.serverId, accountId: first.accountId });
    toast("Connecting in the cloud. You can close this tab now.", "success");
  });
}

async function testProxy(el) {
  const proxyId = el.dataset.proxyId;
  if (!proxyId || state.proxyTests[proxyId]?.loading) return;
  state.proxyTests[proxyId] = { loading: true };
  el.classList.add("loading");
  el.disabled = true;
  const holder = document.getElementById(`proxyResult-${proxyId}`);
  if (holder) holder.innerHTML = proxyTestHtml(proxyId);
  try {
    const result = await request("proxy:test", { proxyId }, 20000);
    state.proxyTests[proxyId] = { ok: true, latencyMs: result.latencyMs, authRequired: Boolean(result.authRequired) };
  } catch (error) {
    state.proxyTests[proxyId] = { ok: false, error: error?.message || "Proxy test failed." };
  }
  if (el.isConnected) {
    el.classList.remove("loading");
    el.disabled = false;
  }
  const current = document.getElementById(`proxyResult-${proxyId}`);
  if (current) current.innerHTML = proxyTestHtml(proxyId);
}

function openDeleteServerConfirm(serverId) {
  const server = serverById(serverId);
  if (!server) return;
  openConfirm({
    title: "Delete server folder?",
    message: `Delete <strong>${esc(server.name)}</strong>? Any bots in this folder disconnect immediately, and its chat, settings and activity are removed from the runner. This cannot be undone.`,
    confirmLabel: "Delete server",
    danger: true,
    onConfirm: async () => {
      await request("server:delete", { serverId: server.id });
      closeModal(true);
      toast(`Deleted ${server.name}.`, "success");
      if (state.route.view === "server" && state.route.serverId === server.id) {
        if (location.hash === "#/overview") renderApp();
        else location.hash = "#/overview";
      }
    }
  });
}

function openDeleteAccountConfirm(accountId) {
  const account = accountById(accountId);
  if (!account) return;
  openConfirm({
    title: "Delete account?",
    message: `Delete <strong>${esc(account.name)}</strong>? It disconnects from every folder, and its cached Microsoft sign-in and chat history are deleted from the runner. This cannot be undone.`,
    confirmLabel: "Delete account",
    danger: true,
    onConfirm: async () => {
      await request("account:delete", { accountId: account.id });
      closeModal(true);
      toast("Account removed.", "success");
      const route = state.route;
      if (route.view === "server" && route.accountId === account.id) {
        const hash = `#/server/${encodeURIComponent(route.serverId)}`;
        if (location.hash === hash) renderApp();
        else location.hash = hash;
      }
    }
  });
}

function openDeleteProxyConfirm(proxyId) {
  const proxy = (state.snapshot?.proxies || []).find((item) => item.id === proxyId);
  if (!proxy) return;
  openConfirm({
    title: "Delete proxy?",
    message: `Delete <strong>${esc(proxy.name)}</strong> (${esc(proxy.host)}:${proxy.port})? Server folders that use it switch back to a direct connection.`,
    confirmLabel: "Delete proxy",
    danger: true,
    onConfirm: async () => {
      await request("proxy:delete", { proxyId: proxy.id });
      delete state.proxyTests[proxyId];
      closeModal(true);
      toast("Proxy removed.", "success");
    }
  });
}

async function confirmOk() {
  const m = state.modal;
  if (!m || m.type !== "confirm" || m.busy) return;
  m.busy = true;
  m.error = "";
  renderModal();
  try {
    await m.onConfirm();
  } catch (error) {
    if (state.modal === m) {
      m.busy = false;
      m.error = error?.message || "That action failed.";
      renderModal();
    } else {
      toast(error?.message || "That action failed.", "error");
    }
  }
}

function chooseAccountType(el) {
  const m = state.modal;
  if (!m || m.type !== "add-account" || el.disabled) return;
  m.kind = el.dataset.kind === "bedrock" ? "bedrock" : el.dataset.kind === "offline" ? "offline" : "java";
  m.error = "";
  renderModal();
}

function suggestServer(el) {
  const m = state.modal;
  if (!m || m.type !== "server") return;
  m.address = el.dataset.address || "";
  const suggestedName = el.dataset.name || "";
  const currentName = String(m.name || "").trim();
  const isOtherSuggestion = POPULAR_SERVERS.some((item) => item.name.toLowerCase() === currentName.toLowerCase());
  if (suggestedName && (!currentName || isOtherSuggestion)) m.name = suggestedName;
  m.probe = null;
  m.error = "";
  renderModal();
}

function handleEditionChange(value) {
  const m = state.modal;
  if (!m || m.type !== "server") return;
  m.edition = value === "bedrock" ? "bedrock" : "java";
  m.version = "auto";
  m.probe = null;
  m.probing = false;
  m.error = "";
  const allowed = new Set(compatibleAccounts(m.edition).map((account) => account.id));
  m.accountIds = (m.accountIds || []).filter((id) => allowed.has(id));
  if (m.edition !== "java") m.proxyId = "";
  renderModal();
}

async function retryHealthFromModal() {
  const info = await refreshRunnerHealth();
  if (state.modal?.type === "auth") renderModal();
  toast(info.online ? "Cloud runner is online." : "Runner is still unreachable.", info.online ? "success" : "error");
}

/* --------------------------------------------------------------------------
   Event wiring
   -------------------------------------------------------------------------- */

let eventsBound = false;

function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("input", onInput);
  document.addEventListener("change", onChange);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("hashchange", handleRouteChange);
}

function onClick(event) {
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  if (action === "modal-backdrop") {
    if (event.target === el) closeModal();
    return;
  }
  if (el.tagName === "A") event.preventDefault();
  if (el.disabled) return;
  switch (action) {
    case "open-auth":
      openAuthModal(el.dataset.mode || "signin");
      break;
    case "toggle-auth-mode":
      switchAccount(el.dataset.mode);
      break;
    case "local-preview":
      startLocalPreview();
      break;
    case "retry-health":
      retryHealthFromModal();
      break;
    case "close-modal":
      closeModal();
      break;
    case "open-sidebar":
      state.sidebarOpen = true;
      syncSidebarClass();
      break;
    case "close-sidebar":
      state.sidebarOpen = false;
      syncSidebarClass();
      break;
    case "toggle-folder": {
      const serverId = el.dataset.serverId;
      if (!serverId) break;
      if (state.collapsedServers.has(serverId)) state.collapsedServers.delete(serverId);
      else state.collapsedServers.add(serverId);
      renderSidebar();
      break;
    }
    case "open-add-account":
      state.sidebarOpen = false;
      syncSidebarClass();
      openAddAccount({ assignServerId: el.dataset.serverId || null });
      break;
    case "open-add-server":
      state.sidebarOpen = false;
      syncSidebarClass();
      openServerModal(null);
      break;
    case "edit-server":
      openServerModal(el.dataset.serverId);
      break;
    case "delete-server":
      openDeleteServerConfirm(el.dataset.serverId);
      break;
    case "bot-toggle":
      toggleBot(el);
      break;
    case "server-connect-all":
      serverConnectAll(el);
      break;
    case "server-disconnect-all":
      serverDisconnectAll(el);
      break;
    case "connect-first":
      connectFirstBot();
      break;
    case "reconnect-runner":
      retryRunnerConnection();
      break;
    case "reset-runner-url":
      applyRunnerUrl("");
      break;
    case "sign-out":
      signOut();
      break;
    case "account-relink":
      withBusy(el, () => startRelinkAccount(el.dataset.accountId));
      break;
    case "account-delete":
      openDeleteAccountConfirm(el.dataset.accountId);
      break;
    case "test-proxy":
      testProxy(el);
      break;
    case "delete-proxy":
      openDeleteProxyConfirm(el.dataset.proxyId);
      break;
    case "copy":
      runAction(async () => {
        const ok = await copyText(el.dataset.copy || "");
        toast(ok ? "Copied to clipboard." : "Could not copy. Select the code and copy it manually.", ok ? "success" : "error");
      });
      break;
    case "select-slot": {
      if (!state.snapshot) break;
      const route = state.route;
      runAction(() => request("bot:select-slot", { serverId: route.serverId, accountId: route.accountId, slot: Number(el.dataset.slot) }));
      break;
    }
    case "use-item":
      runAction(() => request("bot:use-item", { serverId: el.dataset.serverId, accountId: el.dataset.accountId }));
      break;
    case "choose-account-type":
      chooseAccountType(el);
      break;
    case "retry-auth":
      retryAuthFlow();
      break;
    case "probe-server":
      probeServer();
      break;
    case "suggest-server":
      suggestServer(el);
      break;
    case "confirm-ok":
      confirmOk();
      break;
    case "add-schedule":
      addScheduleRow(el.dataset.serverId || state.route.serverId, el.dataset.accountId || state.route.accountId);
      break;
    case "remove-schedule":
      removeScheduleRow(el.dataset.serverId || state.route.serverId, el.dataset.accountId || state.route.accountId, el.dataset.scheduleId);
      break;
    case "save-settings":
      withBusy(el, () => saveBotSettings(el.dataset.serverId, el.dataset.accountId));
      break;
    case "discard-settings":
      discardSettings(el.dataset.serverId, el.dataset.accountId);
      break;
    default:
      break;
  }
}

function onSubmit(event) {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const type = form.dataset.form;
  if (type === "auth") submitAuthForm(form);
  else if (type === "add-account") submitAddAccount(form);
  else if (type === "server") submitServerForm(form);
  else if (type === "proxy") withBusy(form.querySelector("button[type='submit']"), () => submitProxyForm(form));
  else if (type === "chat") submitChatForm(form);
  else if (type === "runner-url") submitRunnerUrl(form);
}

function onInput(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (state.modal?.type === "auth" && target.closest("#authForm") && target.name === "email") {
    state.modal.email = target.value;
    return;
  }
  const modalField = target.dataset.modalField;
  if (modalField && target.tagName === "INPUT" && target.type !== "checkbox") {
    const m = state.modal;
    if (m && (m.type === "server" || m.type === "add-account")) m[modalField] = target.value;
    return;
  }
  if (target.tagName === "SELECT" || (target.tagName === "INPUT" && target.type === "checkbox")) return;
  const pane = target.closest(".settings-pane");
  if (!pane) return;
  const botId = pane.dataset.botId;
  const draft = state.settingsDrafts[botId];
  if (!draft) return;
  if (target.dataset.setting) {
    draft[target.dataset.setting] = target.type === "number" ? (target.value === "" ? "" : Number(target.value)) : target.value;
    markBotDirty(botId);
    return;
  }
  if (target.dataset.field) {
    const row = target.closest("[data-schedule-id]");
    if (!row) return;
    const item = (draft.schedule || []).find((entry) => entry.id === row.dataset.scheduleId);
    if (!item) return;
    if (target.dataset.field === "intervalSec") item.intervalSec = target.value === "" ? "" : Number(target.value);
    else item[target.dataset.field] = target.value;
    markBotDirty(botId);
  }
}

function onChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const modalField = target.dataset.modalField;
  if (modalField) {
    const m = state.modal;
    if (m && m.type === "server") {
      if (modalField === "edition") {
        handleEditionChange(target.value);
        return;
      }
      if (modalField === "version") { m.version = target.value || "auto"; return; }
      if (modalField === "proxyId") { m.proxyId = target.value || ""; return; }
      if (modalField === "connectAfter") { m.connectAfter = target.checked; return; }
    }
    return;
  }
  if (target.hasAttribute("data-account-check")) {
    const m = state.modal;
    if (!m || m.type !== "server") return;
    const set = new Set(m.accountIds || []);
    if (target.checked) set.add(target.value);
    else set.delete(target.value);
    m.accountIds = [...set];
    return;
  }
  const pane = target.closest(".settings-pane");
  if (!pane) return;
  const botId = pane.dataset.botId;
  const draft = state.settingsDrafts[botId];
  if (!draft) return;
  if (target.dataset.setting) {
    if (target.type === "checkbox") draft[target.dataset.setting] = target.checked;
    else if (target.type === "number") draft[target.dataset.setting] = target.value === "" ? "" : Number(target.value);
    else draft[target.dataset.setting] = target.value;
    markBotDirty(botId);
    return;
  }
  if (target.dataset.field) {
    const row = target.closest("[data-schedule-id]");
    if (!row) return;
    const item = (draft.schedule || []).find((entry) => entry.id === row.dataset.scheduleId);
    if (!item) return;
    if (target.dataset.field === "enabled") item.enabled = target.checked;
    else if (target.dataset.field === "intervalSec") item.intervalSec = target.value === "" ? "" : Number(target.value);
    else item[target.dataset.field] = target.value;
    markBotDirty(botId);
  }
}

function onKeydown(event) {
  if (event.key !== "Escape") return;
  if (state.modal) {
    closeModal();
    return;
  }
  if (state.sidebarOpen) {
    state.sidebarOpen = false;
    syncSidebarClass();
  }
}

function handleRouteChange() {
  const route = parseRoute();
  if (!state.user) {
    if (route.view !== "landing" && state.modal?.type !== "auth") openAuthModal("signin");
    return;
  }
  if (route.view === "landing") {
    try { history.replaceState(null, "", "#/overview"); } catch {}
    state.route = { view: "overview" };
  } else {
    state.route = route;
  }
  state.sidebarOpen = false;
  syncSidebarClass();
  if (state.route.view === "server" && state.route.serverId && state.route.accountId) {
    state.lastTabs[botKey(state.route.serverId, state.route.accountId)] = state.route.tab || "console";
  }
  renderApp();
  try { window.scrollTo({ top: 0, behavior: "auto" }); } catch {}
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

async function boot() {
  bindEvents();
  try { history.scrollRestoration = "manual"; } catch {}
  state.route = parseRoute();
  let local = false;
  try { local = localStorage.getItem(LOCAL_FLAG) === "1"; } catch {}
  if (local) {
    state.mode = "local";
    state.user = { id: "local:preview", email: "Local preview" };
    state.session = null;
    enterApp();
    return;
  }
  if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
    try {
      const supabase = await getSupabase();
      const { data } = await supabase.auth.getSession();
      if (data?.session) {
        state.mode = "supabase";
        handleSignedIn(data.session);
        return;
      }
    } catch (error) {
      console.warn("Supabase session check failed", error);
    }
  }
  showLanding();
  if (state.route.view !== "landing") {
    openAuthModal("signin");
  } else {
    refreshRunnerHealth({ silent: true }).then(() => {
      if (state.modal?.type === "auth") renderModal();
    });
  }
}

boot();

