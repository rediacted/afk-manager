import fs from "node:fs";
import path from "node:path";

function emptyUser() {
  return {
    accounts: [],
    servers: [],
    proxies: [],
    botConfigs: {},
    desired: {},
    activity: [],
    chat: {}
  };
}

function normalizeUser(raw) {
  const user = emptyUser();
  if (!raw || typeof raw !== "object") return user;
  if (Array.isArray(raw.accounts)) user.accounts = raw.accounts;
  if (Array.isArray(raw.servers)) user.servers = raw.servers;
  if (Array.isArray(raw.proxies)) user.proxies = raw.proxies;
  if (raw.botConfigs && typeof raw.botConfigs === "object") user.botConfigs = raw.botConfigs;
  if (raw.desired && typeof raw.desired === "object") user.desired = raw.desired;
  if (Array.isArray(raw.activity)) user.activity = raw.activity;
  if (raw.chat && typeof raw.chat === "object") user.chat = raw.chat;
  return user;
}

export function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, "runner.json");
  let data = { version: 1, users: {} };

  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (parsed && typeof parsed === "object" && parsed.users && typeof parsed.users === "object") {
        data = { version: 1, users: parsed.users };
      }
    } catch (error) {
      const backup = `${file}.corrupt-${Date.now()}`;
      try {
        fs.copyFileSync(file, backup);
      } catch {}
      console.error(`[store] Could not read ${file}; starting a new store (backup: ${backup}): ${error.message}`);
    }
  }

  let saveTimer = null;
  let dirty = false;

  function saveNow() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    dirty = false;
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
      fs.renameSync(tmp, file);
    } catch (error) {
      console.error(`[store] Save failed: ${error.message}`);
    }
  }

  function save() {
    dirty = true;
    if (saveTimer) return;
    saveTimer = setTimeout(saveNow, 200);
  }

  function getUser(userId) {
    if (!data.users[userId]) {
      data.users[userId] = emptyUser();
      save();
    } else if (!data.users[userId].accounts) {
      data.users[userId] = normalizeUser(data.users[userId]);
    }
    return data.users[userId];
  }

  function allUsers() {
    return data.users;
  }

  function flush() {
    if (dirty || saveTimer) saveNow();
  }

  return { dataDir, file, getUser, allUsers, normalizeUser, save, saveNow, flush };
}
