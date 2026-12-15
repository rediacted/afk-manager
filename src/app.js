import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js?v=0.1.3";

const $ = (id) => document.getElementById(id);
const frame = $("gameFrame");
const gameStage = $("gameStage");
const chatLog = $("chatLog");
let supabase = null;
let authMode = "signin";
let connected = false;
let bridgeReady = false;
let afkRunning = false;
let loadingGame = false;
let bridgeTimeout = null;

function setAuthMessage(message, kind = "") {
  $("authMessage").textContent = message;
  $("authMessage").className = `message ${kind}`;
}
function setTopStatus(message, active = false) {
  $("topStatus").textContent = message;
  document.querySelector(".status-pill").classList.toggle("active", active);
}
function setBridgeStatus(message, kind = "wait") {
  $("bridgeStatus").textContent = message;
  $("bridgeStatus").className = `state-${kind}`;
}
function showDashboard(user) {
  $("authScreen").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("accountEmail").textContent = user?.email || "";
  $("welcomeText").textContent = user?.email ? `Signed in as ${user.email}` : "Your browser session is controlled from here.";
}
function showAuth() {
  $("dashboard").classList.add("hidden");
  $("authScreen").classList.remove("hidden");
}
function addChatLine(message, kind = "system") {
  const line = document.createElement("p");
  line.className = `chat-${kind}`;
  line.textContent = String(message).slice(0, 500);
  chatLog.appendChild(line);
  while (chatLog.children.length > 80) chatLog.removeChild(chatLog.firstChild);
  chatLog.scrollTop = chatLog.scrollHeight;
}
function updateSession(running) {
  afkRunning = Boolean(running);
  $("sessionState").textContent = afkRunning ? "Running" : "Stopped";
  $("sessionDetail").textContent = afkRunning ? "AFK helper is active until you stop it." : (bridgeReady ? "Ready when you are." : "Connect a compatible client first.");
  $("sessionDot").classList.toggle("running", afkRunning);
  $("startButton").disabled = !(connected && bridgeReady && !afkRunning);
  $("stopButton").disabled = !afkRunning;
  setTopStatus(afkRunning ? "AFK running" : connected ? "Game connected" : "Not connected", afkRunning || connected);
}
function stopAfk(log = true) {
  if (bridgeReady && frame.contentWindow) frame.contentWindow.postMessage({ type: "AFK_MANAGER_STOP" }, window.location.origin);
  updateSession(false);
  if (log) addChatLine("AFK helper stopped.");
}
function connectGame() {
  const raw = $("clientUrlInput").value.trim();
  if (!raw) return addChatLine("Enter a client URL first.");
  let url;
  try { url = new URL(raw, window.location.href); }
  catch { return addChatLine("That client URL is not valid."); }
  if (!["https:", "http:"].includes(url.protocol)) return addChatLine("Only HTTP(S) URLs are supported.");

  stopAfk(false);
  connected = false;
  bridgeReady = false;
  loadingGame = true;
  clearTimeout(bridgeTimeout);
  setBridgeStatus("Loading client…");
  $("viewStatus").textContent = "Loading…";
  $("emptyState").classList.remove("hidden");
  frame.classList.add("visible");
  frame.src = url.href;
  updateSession(false);
}
function handleFrameLoad() {
  if (!loadingGame) return;
  loadingGame = false;
  connected = true;
  $("reloadGameButton").disabled = false;
  $("emptyState").classList.add("hidden");
  let url;
  try { url = new URL(frame.src); } catch { url = null; }
  if (!url || url.origin !== window.location.origin) {
    setBridgeStatus("Cross-site: control blocked", "error");
    $("viewStatus").textContent = "View only · cross-site";
    addChatLine("This client is on another origin. Same-origin hosting is required for controls and separate chat.");
    updateSession(false);
    return;
  }
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error("The browser denied same-origin access.");
    let script = doc.getElementById("afk-manager-bridge");
    if (!script) {
      script = doc.createElement("script");
      script.id = "afk-manager-bridge";
      script.src = new URL("./src/afk-bridge.js", window.location.href).href;
      script.async = true;
      doc.head.appendChild(script);
    }
    $("viewStatus").textContent = doc.querySelector("canvas") ? "Live · interactive" : "Client loaded";
    setBridgeStatus("Waiting for bridge…");
    bridgeTimeout = setTimeout(() => {
      if (!bridgeReady) {
        setBridgeStatus("Bridge not detected", "error");
        addChatLine("The bridge could not be detected. Check the client Content Security Policy or add src/afk-bridge.js to the client page directly.");
      }
    }, 8000);
  } catch (error) {
    setBridgeStatus("Same-origin access failed", "error");
    $("viewStatus").textContent = "View unavailable";
    addChatLine(error.message);
  }
  updateSession(false);
}
frame.addEventListener("load", handleFrameLoad);

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "AFK_MANAGER_READY") {
    bridgeReady = true;
    clearTimeout(bridgeTimeout);
    setBridgeStatus("Ready", "ready");
    $("viewStatus").textContent = "Live · interactive";
    addChatLine("Game bridge connected. You can start or stop the helper.");
    updateSession(false);
  } else if (data.type === "AFK_MANAGER_STATE") {
    updateSession(Boolean(data.running));
  } else if (data.type === "AFK_GAME_CHAT") {
    if (data.message) addChatLine(data.message, "game");
  } else if (data.type === "AFK_MANAGER_ERROR") {
    addChatLine(data.message || "Client bridge error");
  }
});

$("openGameButton").addEventListener("click", connectGame);
$("openNewTabButton").addEventListener("click", () => {
  const raw = $("clientUrlInput").value.trim();
  if (!raw) return addChatLine("Enter a client URL first.");
  let url;
  try { url = new URL(raw, window.location.href); }
  catch { return addChatLine("That client URL is not valid."); }
  if (!["https:", "http:"].includes(url.protocol)) return addChatLine("Only HTTP(S) URLs are supported.");
  const opened = window.open(url.href, "_blank", "noopener,noreferrer");
  if (!opened) addChatLine("The browser blocked the new tab. Allow pop-ups for this site and try again.");
  else addChatLine("Opened Eaglercraft in a separate tab. This dashboard cannot control or read chat from that cross-site tab.");
});
$("reloadGameButton").addEventListener("click", () => {
  if (!connected) return;
  stopAfk(false);
  bridgeReady = false;
  loadingGame = true;
  setBridgeStatus("Reloading…");
  frame.contentWindow.location.reload();
});
$("startButton").addEventListener("click", () => {
  if (!bridgeReady || !connected || afkRunning) return;
  frame.contentWindow.postMessage({ type: "AFK_MANAGER_START", intervalMs: 30000 }, window.location.origin);
  updateSession(true);
  addChatLine("AFK helper started. Press Stop to end the session.");
});
$("stopButton").addEventListener("click", () => stopAfk(true));
$("fullscreenButton").addEventListener("click", () => {
  if (gameStage.requestFullscreen) gameStage.requestFullscreen().catch(() => {});
});
$("authModeToggle").addEventListener("click", () => {
  authMode = authMode === "signin" ? "signup" : "signin";
  $("authTitle").textContent = authMode === "signup" ? "Create your account" : "Welcome back";
  $("authDescription").textContent = authMode === "signup" ? "Create a free AFK Manager account." : "Sign in to open your dashboard.";
  $("authSubmit").textContent = authMode === "signup" ? "Create account" : "Sign in";
  $("authModeToggle").textContent = authMode === "signup" ? "Already have an account? Sign in" : "New here? Create an account";
  $("passwordInput").setAttribute("autocomplete", authMode === "signup" ? "new-password" : "current-password");
  setAuthMessage("");
});

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return setAuthMessage("Accounts are not configured yet. Add your Supabase URL and publishable key to src/config.js.", "error");
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  $("authSubmit").disabled = true;
  setAuthMessage(authMode === "signup" ? "Creating account…" : "Signing in…");
  try {
    if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: "https://rediacted.github.io/afk-manager/" } });
      if (error) throw error;
      if (data.session) showDashboard(data.user);
      else setAuthMessage("Account created. Check your email to confirm it, then sign in.", "success");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      showDashboard(data.user);
    }
  } catch (error) {
    setAuthMessage(error.message || "Authentication failed.", "error");
  } finally {
    $("authSubmit").disabled = false;
  }
});
$("signOutButton").addEventListener("click", async () => {
  stopAfk(false);
  if (supabase) await supabase.auth.signOut();
  showAuth();
  setTopStatus("Not connected");
});
window.addEventListener("beforeunload", () => stopAfk(false));

if (SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_PROJECT") && SUPABASE_PUBLISHABLE_KEY && !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_")) {
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) showDashboard(data.session.user);
    supabase.auth.onAuthStateChange((_event, session) => session?.user ? showDashboard(session.user) : showAuth());
  } catch (error) {
    setAuthMessage("Could not load Supabase: " + error.message, "error");
  }
} else {
  setAuthMessage("Setup required: add your Supabase URL and publishable key to src/config.js.", "error");
}
