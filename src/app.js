import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js?v=0.2.0";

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
let currentUser = null;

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
  currentUser = user || null;
  $("authScreen").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("accountEmail").textContent = user?.email || "";
  $("welcomeText").textContent = user?.email ? `Signed in as ${user.email}` : "Your browser session is controlled from here.";
  if (user?.id && supabase) loadManagerData();
}
function showAuth() {
  currentUser = null;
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
  connected = false;
  bridgeReady = false;
  $("reloadGameButton").disabled = true;
  $("emptyState").classList.add("hidden");

  let url;
  try { url = new URL(frame.src); } catch { url = null; }
  if (!url || url.origin !== window.location.origin) {
    setBridgeStatus("Cross-site: control blocked", "error");
    $("viewStatus").textContent = "View only · cross-site";
    addChatLine("AFK control requires the integrated same-site HighSix client. The original external client is view-only.");
    updateSession(false);
    return;
  }

  try {
    const gameWindow = frame.contentWindow;
    if (!gameWindow || gameWindow.__AFK_MANAGER_CLIENT__ !== true) {
      setBridgeStatus("AFK-enabled client not found", "error");
      $("viewStatus").textContent = "Client build unavailable";
      addChatLine("The AFK-enabled HighSix 26.2 build has not been deployed into this site yet. Check the HighSix build workflow, then reload this page.");
      updateSession(false);
      return;
    }

    connected = true;
    $("reloadGameButton").disabled = false;
    const doc = frame.contentDocument;
    $("viewStatus").textContent = doc && doc.querySelector("canvas") ? "Live · interactive" : "Client loaded";
    setBridgeStatus("Waiting for AFK bridge…");
    gameWindow.postMessage({ type: "AFK_MANAGER_PING" }, window.location.origin);

    bridgeTimeout = setTimeout(() => {
      if (!bridgeReady) {
        setBridgeStatus("Bridge did not respond", "error");
        addChatLine("The HighSix AFK bridge did not respond. Reload the game client and try again.");
      }
    }, 8000);
  } catch (error) {
    connected = false;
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

$("openGameButton").addEventListener("click", () => { const url = $("clientUrlInput").value.trim(); try { const parsed = new URL(url); if (!["https:", "http:"].includes(parsed.protocol)) throw new Error("Only HTTP(S) URLs are supported."); window.open(parsed.href, "_blank", "noopener,noreferrer"); addChatLine("Opened Eaglercraft in a new tab. The external client is view-only from this dashboard."); } catch { addChatLine("Enter a valid HTTP(S) client URL first."); } });
$("openNewTabButton").addEventListener("click", () => {
  const originalUrl = "https://eaglercraft-26-2-u1-cdn.u2471966200.workers.dev/eaglercraft-26.2-u1.html?v=u1";
  window.open(originalUrl, "_blank", "noopener,noreferrer");
  addChatLine("Opened the original external Eaglercraft client. It is view-only; use the integrated HighSix client for AFK controls.");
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


// AFK Manager account and server profiles. These records never contain login credentials.
const editionLabel = (value) => ({ eaglercraft: "Eaglercraft", java: "Java Edition", bedrock: "Bedrock" }[value] || value);
const safeText = (value) => String(value ?? "");
function renderRecords(target, rows, kind) {
  const list = $(target);
  list.replaceChildren();
  if (!rows?.length) {
    const empty = document.createElement("p");
    empty.className = "empty-record";
    empty.textContent = kind === "account" ? "No saved profiles yet." : "No saved servers yet.";
    list.appendChild(empty);
    return;
  }
  for (const row of rows) {
    const card = document.createElement("div");
    card.className = "record-card";
    const main = document.createElement("div");
    main.className = "record-main";
    const title = document.createElement("strong");
    title.textContent = kind === "account" ? row.display_name : row.name;
    const detail = document.createElement("span");
    detail.textContent = kind === "account"
      ? editionLabel(row.edition) + (row.notes ? " · " + row.notes : "")
      : editionLabel(row.edition) + " · " + row.address + (row.port ? ":" + row.port : "") + " · " + (row.version || "Auto");
    main.append(title, detail);
    const actions = document.createElement("div");
    actions.className = "record-actions";
    const remove = document.createElement("button");
    remove.className = "small-delete";
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteRecord(kind, row.id));
    actions.append(remove);
    card.append(main, actions);
    list.append(card);
  }
}
async function recordActivity(message, eventType = "dashboard") {
  if (!supabase || !currentUser?.id) return;
  await supabase.from("afk_activity").insert({ user_id: currentUser.id, event_type: eventType, message });
}
async function loadManagerData() {
  if (!supabase || !currentUser?.id) return;
  const [accounts, servers, activity] = await Promise.all([
    supabase.from("afk_accounts").select("id,display_name,edition,notes,created_at").order("created_at", { ascending: false }),
    supabase.from("afk_servers").select("id,name,address,port,edition,version,created_at").order("created_at", { ascending: false }),
    supabase.from("afk_activity").select("id,message,created_at").order("created_at", { ascending: false }).limit(12)
  ]);
  if (accounts.error || servers.error || activity.error) {
    addChatLine("Could not load saved profiles: " + (accounts.error || servers.error || activity.error).message);
    return;
  }
  renderRecords("accountList", accounts.data, "account");
  renderRecords("serverList", servers.data, "server");
  $("accountCount").textContent = String(accounts.data.length);
  $("serverCount").textContent = String(servers.data.length);
  const activityList = $("activityList");
  activityList.replaceChildren();
  if (!activity.data.length) {
    const empty = document.createElement("p");
    empty.className = "empty-record";
    empty.textContent = "No recent activity yet.";
    activityList.append(empty);
  } else {
    for (const item of activity.data) {
      const line = document.createElement("div");
      line.className = "activity-item";
      const message = document.createElement("span");
      message.textContent = item.message;
      const date = document.createElement("span");
      date.textContent = new Date(item.created_at).toLocaleString();
      line.append(message, date);
      activityList.append(line);
    }
  }
}
async function deleteRecord(kind, id) {
  if (!supabase || !currentUser?.id) return;
  const table = kind === "account" ? "afk_accounts" : "afk_servers";
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) return addChatLine("Could not delete record: " + error.message);
  await recordActivity((kind === "account" ? "Deleted a game profile" : "Deleted a server profile"), "delete");
  await loadManagerData();
}
$("accountForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase || !currentUser?.id) return;
  const button = event.submitter;
  button.disabled = true;
  const record = {
    user_id: currentUser.id,
    display_name: $("accountName").value.trim(),
    edition: $("accountEdition").value,
    notes: $("accountNotes").value.trim()
  };
  const { error } = await supabase.from("afk_accounts").insert(record);
  button.disabled = false;
  if (error) return addChatLine("Could not save profile: " + error.message);
  event.target.reset();
  await recordActivity("Saved game profile: " + record.display_name, "account");
  await loadManagerData();
});
$("serverForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase || !currentUser?.id) return;
  const button = event.submitter;
  button.disabled = true;
  const portValue = $("serverPort").value.trim();
  const record = {
    user_id: currentUser.id,
    name: $("serverName").value.trim(),
    address: $("serverAddress").value.trim(),
    port: portValue ? Number(portValue) : null,
    edition: $("serverEdition").value,
    version: $("serverVersion").value.trim() || "Auto"
  };
  const { error } = await supabase.from("afk_servers").insert(record);
  button.disabled = false;
  if (error) return addChatLine("Could not save server: " + error.message);
  event.target.reset();
  $("serverVersion").value = "Auto";
  await recordActivity("Saved server profile: " + record.name, "server");
  await loadManagerData();
});
$("refreshRecordsButton").addEventListener("click", loadManagerData);
