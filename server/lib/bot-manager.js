import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { createSecretBox, shortHash } from "./security.js";
import {
  BEDROCK_LATEST,
  BEDROCK_VERSIONS,
  BotSession,
  JAVA_LATEST,
  JAVA_OLDEST,
  JAVA_VERSIONS,
  detectJavaServer
} from "./bot-session.js";
import {
  DEFAULT_BOT_SETTINGS,
  UserError,
  chatComponentToText,
  clampInt,
  cleanLine,
  formatError,
  humanizeConnectionError,
  isFatalAuthMessage,
  newId,
  normalizeAccountName,
  normalizeAddress,
  normalizeBotSettings,
  normalizeOfflineUsername,
  serverNameFromAddress
} from "./util.js";

const require = createRequire(import.meta.url);
const { Authflow, Titles } = require("prismarine-auth");

export const RUNNER_VERSION = "0.4.0";

function envLimit(name, fallback) {
  return clampInt(process.env[name], 1, 100, fallback);
}

function posixPath(...parts) {
  return path.join(...parts);
}

export class BotManager {
  constructor({ store, authenticator, dataDir, logger = console }) {
    this.store = store;
    this.authenticator = authenticator;
    this.dataDir = dataDir;
    this.authRoot = posixPath(dataDir, "auth");
    this.logger = logger;
    fs.mkdirSync(this.authRoot, { recursive: true, mode: 0o700 });
    this.box = createSecretBox(dataDir);

    this.limits = {
      maxConnections: envLimit("MAX_ACTIVE_CONNECTIONS", 8),
      maxAccounts: envLimit("MAX_ACCOUNTS", 50),
      maxServers: envLimit("MAX_SERVERS", 50),
      maxProxies: envLimit("MAX_PROXIES", 50)
    };

    this.startedAt = Date.now();
    this.clients = new Map();
    this.sessions = new Map();
    this.pending = new Map();
    this.notifyTimers = new Map();
    this.updateTimer = null;
    this.heartbeatTimer = null;
  }

  log(...args) {
    this.logger.log("[runner]", ...args);
  }

  // ---------------------------------------------------------------- state helpers

  botKey(serverId, accountId) {
    return `${serverId}:${accountId}`;
  }

  sessionKey(uid, botKey) {
    return `${uid}::${botKey}`;
  }

  publicAccount(account) {
    return {
      id: account.id,
      name: account.name,
      username: account.username,
      type: account.type,
      status: account.status || "ready",
      createdAt: account.createdAt
    };
  }

  publicProxy(proxy) {
    return {
      id: proxy.id,
      name: proxy.name,
      host: proxy.host,
      port: proxy.port,
      username: proxy.username || "",
      hasPassword: Boolean(proxy.passwordEnc),
      createdAt: proxy.createdAt
    };
  }

  getAccount(uid, accountId) {
    return this.store.getUser(uid).accounts.find((account) => account.id === accountId) || null;
  }

  getServer(uid, serverId) {
    return this.store.getUser(uid).servers.find((server) => server.id === serverId) || null;
  }

  getProxy(uid, proxyId) {
    return this.store.getUser(uid).proxies.find((proxy) => proxy.id === proxyId) || null;
  }

  getProxyForConnection(uid, proxyId) {
    const proxy = this.getProxy(uid, proxyId);
    if (!proxy) return null;
    return { ...proxy, password: this.box.decrypt(proxy.passwordEnc) };
  }

  getBotConfig(uid, botKey) {
    const user = this.store.getUser(uid);
    return normalizeBotSettings(user.botConfigs[botKey] || {}, DEFAULT_BOT_SETTINGS);
  }

  getChat(uid, botKey) {
    const user = this.store.getUser(uid);
    return Array.isArray(user.chat[botKey]) ? user.chat[botKey] : [];
  }

  getActivity(uid) {
    const user = this.store.getUser(uid);
    return Array.isArray(user.activity) ? user.activity : [];
  }

  setDesired(uid, botKey, { online, proxyId = null }) {
    const user = this.store.getUser(uid);
    user.desired[botKey] = { online: Boolean(online), proxyId: proxyId || null };
    this.store.save();
  }

  addActivity(uid, entry) {
    const user = this.store.getUser(uid);
    const full = {
      id: newId("act"),
      at: Date.now(),
      message: cleanLine(entry.message, 260),
      type: entry.type || "info",
      botId: entry.botId || null,
      serverId: entry.serverId || null
    };
    user.activity.unshift(full);
    if (user.activity.length > 200) user.activity.length = 200;
    this.store.save();
    this.sendToUser(uid, { type: "activity", entry: full });
    return full;
  }

  addChat(uid, botKey, entry) {
    const user = this.store.getUser(uid);
    if (!Array.isArray(user.chat[botKey])) user.chat[botKey] = [];
    user.chat[botKey].push(entry);
    if (user.chat[botKey].length > 80) user.chat[botKey].splice(0, user.chat[botKey].length - 80);
    this.store.save();
    this.sendToUser(uid, { type: "chat", botId: botKey, entry });
  }

  onAccountUsernameLearned(uid, accountId, username) {
    const account = this.getAccount(uid, accountId);
    if (!account || account.username === username) return;
    account.username = username;
    this.store.save();
    this.broadcastSnapshot(uid);
  }

  pendingForUser(uid) {
    const list = [];
    for (const pending of this.pending.values()) {
      if (pending.uid !== uid) continue;
      list.push({
        id: pending.id,
        kind: pending.kind,
        name: pending.name,
        status: pending.status,
        code: pending.code,
        verificationUri: pending.verificationUri,
        expiresAt: pending.expiresAt,
        error: pending.error,
        createdAt: pending.createdAt,
        relinkAccountId: pending.relinkAccountId || null
      });
    }
    return list;
  }

  countActive(uid) {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.uid !== uid) continue;
      if (session.desiredOnline || ["connecting", "online", "reconnecting"].includes(session.state)) count += 1;
    }
    return count;
  }

  ensureConfig(uid, botKey, defaults = null) {
    const user = this.store.getUser(uid);
    if (!user.botConfigs[botKey]) {
      user.botConfigs[botKey] = normalizeBotSettings(defaults || {}, DEFAULT_BOT_SETTINGS);
      this.store.save();
    } else if (defaults) {
      user.botConfigs[botKey] = normalizeBotSettings(defaults, user.botConfigs[botKey]);
      this.store.save();
    }
  }

  baseRuntime(uid, server, account, { full = false } = {}) {
    const user = this.store.getUser(uid);
    const botKey = this.botKey(server.id, account.id);
    const config = this.getBotConfig(uid, botKey);
    const desired = user.desired[botKey];
    const runtime = {
      botId: botKey,
      serverId: server.id,
      accountId: account.id,
      accountName: account.name || account.username || "Account",
      username: account.username || "",
      accountType: account.type || "offline",
      serverName: server.name,
      serverAddress: server.address,
      edition: server.edition,
      state: "offline",
      message: desired?.online ? "Queued to connect" : "Not connected",
      desiredOnline: Boolean(desired?.online),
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
      proxyName: desired?.proxyId ? this.getProxy(uid, desired.proxyId)?.name || null : null,
      settings: config
    };
    if (full) {
      runtime.chat = this.getChat(uid, botKey);
      runtime.activity = this.getActivity(uid)
        .filter((entry) => entry.botId === botKey)
        .slice(0, 30);
    }
    return runtime;
  }

  buildBotMap(uid, { full = false } = {}) {
    const user = this.store.getUser(uid);
    const bots = {};
    for (const server of user.servers) {
      for (const accountId of server.accountIds || []) {
        const account = user.accounts.find((item) => item.id === accountId);
        if (!account) continue;
        const botKey = this.botKey(server.id, accountId);
        const session = this.sessions.get(this.sessionKey(uid, botKey));
        if (session) {
          const runtime = session.serialize({ full });
          const desired = user.desired[botKey];
          runtime.desiredOnline = Boolean(desired?.online);
          bots[botKey] = runtime;
        } else {
          bots[botKey] = this.baseRuntime(uid, server, account, { full });
        }
      }
    }
    return bots;
  }

  buildSnapshot(uid) {
    const user = this.store.getUser(uid);
    return {
      runner: {
        online: true,
        version: RUNNER_VERSION,
        startedAt: this.startedAt,
        limits: {
          maxConnections: this.limits.maxConnections,
          maxAccounts: this.limits.maxAccounts,
          maxServers: this.limits.maxServers,
          maxProxies: this.limits.maxProxies
        },
        supported: {
          java: { versions: JAVA_VERSIONS, latest: JAVA_LATEST, oldest: JAVA_OLDEST },
          bedrock: { versions: BEDROCK_VERSIONS.slice(0, 18), latest: BEDROCK_LATEST }
        },
        localAuth: this.authenticator.allowLocalAuth
      },
      accounts: user.accounts.map((account) => this.publicAccount(account)),
      servers: user.servers,
      proxies: user.proxies.map((proxy) => this.publicProxy(proxy)),
      bots: this.buildBotMap(uid, { full: true }),
      pendingAuths: this.pendingForUser(uid),
      activity: user.activity.slice(0, 120)
    };
  }

  // ---------------------------------------------------------------- transport

  sendJson(ws, payload) {
    if (ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }

  sendToUser(uid, payload) {
    for (const [ws, client] of this.clients) {
      if (client.user.id === uid) this.sendJson(ws, payload);
    }
  }

  broadcastSnapshot(uid) {
    const state = this.buildSnapshot(uid);
    this.sendToUser(uid, { type: "snapshot", state, serverTime: Date.now() });
  }

  broadcastBotUpdates(uid) {
    if (!this.clients.size) return;
    const bots = this.buildBotMap(uid, { full: false });
    this.sendToUser(uid, { type: "bot:update", bots, serverTime: Date.now() });
  }

  notifyChange(uid, immediate = false) {
    if (immediate) {
      const timer = this.notifyTimers.get(uid);
      if (timer) clearTimeout(timer);
      this.notifyTimers.delete(uid);
      this.broadcastBotUpdates(uid);
      return;
    }
    if (this.notifyTimers.has(uid)) return;
    const timer = setTimeout(() => {
      this.notifyTimers.delete(uid);
      this.broadcastBotUpdates(uid);
    }, 120);
    this.notifyTimers.set(uid, timer);
  }

  attachWebSocket(ws) {
    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    let client = null;
    const authTimer = setTimeout(() => {
      if (!client) {
        this.sendJson(ws, { type: "auth:error", error: "Sign-in timed out." });
        try {
          ws.close(4001, "Authentication timeout");
        } catch {}
      }
    }, 10000);

    ws.on("message", async (raw) => {
      let msg;
      try {
        const text = String(raw);
        if (text.length > 32768) throw new Error("Message too large");
        msg = JSON.parse(text);
      } catch {
        this.sendJson(ws, { type: "error", error: "Invalid message." });
        return;
      }
      if (!msg || typeof msg !== "object") return;

      if (!client) {
        if (msg.type !== "auth") {
          this.sendJson(ws, { type: "auth:error", error: "Authentication required." });
          try {
            ws.close(4001, "Authentication required");
          } catch {}
          return;
        }
        clearTimeout(authTimer);
        const user = await this.authenticator.authenticate(msg.token);
        if (!user) {
          this.sendJson(ws, { type: "auth:error", error: "Sign-in could not be verified. Sign in again or check the runner URL." });
          try {
            ws.close(4001, "Invalid authentication");
          } catch {}
          return;
        }
        if (this.clients.size >= 600) {
          this.sendJson(ws, { type: "auth:error", error: "This runner is busy. Try again soon." });
          try {
            ws.close(1013, "Runner busy");
          } catch {}
          return;
        }
        client = { user, authedAt: Date.now(), commandTimes: [] };
        this.clients.set(ws, client);
        this.sendJson(ws, { type: "hello", runner: { version: RUNNER_VERSION, startedAt: this.startedAt }, user: { email: user.email, local: user.local } });
        this.sendJson(ws, { type: "snapshot", state: this.buildSnapshot(user.id), serverTime: Date.now() });
        return;
      }

      if (msg.type === "ping") {
        this.sendJson(ws, { type: "pong", time: Date.now() });
        return;
      }

      const now = Date.now();
      client.commandTimes = client.commandTimes.filter((time) => now - time < 10000);
      if (client.commandTimes.length >= 100) {
        if (msg.reqId) this.sendJson(ws, { type: "response", reqId: msg.reqId, ok: false, error: "Too many actions. Wait a moment and try again." });
        return;
      }
      client.commandTimes.push(now);

      const reqId = typeof msg.reqId === "string" || typeof msg.reqId === "number" ? msg.reqId : null;
      try {
        const data = await this.route(client.user, msg);
        if (reqId !== null) this.sendJson(ws, { type: "response", reqId, ok: true, data });
      } catch (error) {
        const message = error instanceof UserError ? error.message : humanizeConnectionError(error);
        if (!(error instanceof UserError)) this.log("Command failed:", msg.type, formatError(error));
        if (reqId !== null) this.sendJson(ws, { type: "response", reqId, ok: false, error: message });
        else this.sendJson(ws, { type: "error", error: message });
      }
    });

    ws.on("close", () => {
      clearTimeout(authTimer);
      this.clients.delete(ws);
    });

    ws.on("error", () => {
      clearTimeout(authTimer);
      this.clients.delete(ws);
    });
  }

  // ---------------------------------------------------------------- lifecycle

  start() {
    this.updateTimer = setInterval(() => {
      const now = Date.now();
      const users = new Set();
      for (const client of this.clients.values()) users.add(client.user.id);
      for (const uid of users) {
        const bots = this.buildBotMap(uid, { full: false });
        this.sendToUser(uid, { type: "bot:update", bots, serverTime: now });
      }
      for (const [authId, pending] of this.pending) {
        if (pending.cancelled && now - (pending.cancelledAt || 0) > 60000) this.pending.delete(authId);
      }
    }, 2000);
    this.updateTimer.unref?.();

    this.heartbeatTimer = setInterval(() => {
      for (const ws of this.clients.keys()) {
        if (ws.isAlive === false) {
          try {
            ws.terminate();
          } catch {}
          this.clients.delete(ws);
          continue;
        }
        ws.isAlive = false;
        try {
          ws.ping();
        } catch {}
      }
    }, 25000);
    this.heartbeatTimer.unref?.();

    this.resumeDesired();
  }

  resumeDesired() {
    for (const [uid, user] of Object.entries(this.store.allUsers())) {
      for (const [botKey, desired] of Object.entries(user.desired || {})) {
        if (!desired?.online) continue;
        const [serverId, accountId] = botKey.split(":");
        const server = user.servers?.find((item) => item.id === serverId);
        const account = user.accounts?.find((item) => item.id === accountId);
        if (!server || !account || account.status !== "ready") {
          user.desired[botKey] = { online: false, proxyId: desired.proxyId || null };
          this.store.save();
          continue;
        }
        const session = this.session(uid, serverId, accountId, desired.proxyId);
        session.desiredOnline = true;
        session.start().catch((error) => this.log("Resume failed:", formatError(error)));
      }
    }
  }

  stop() {
    if (this.updateTimer) clearInterval(this.updateTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    for (const timer of this.notifyTimers.values()) clearTimeout(timer);
    this.notifyTimers.clear();
    for (const pending of this.pending.values()) pending.cancelled = true;
    for (const session of this.sessions.values()) {
      const wasDesired = session.desiredOnline;
      session.stop({ shutdown: true });
      session.desiredOnline = wasDesired;
    }
    for (const ws of this.clients.keys()) {
      try {
        ws.close(1001, "Runner shutting down");
      } catch {}
    }
    this.clients.clear();
    this.store.flush();
  }

  session(uid, serverId, accountId, proxyId = null) {
    const botKey = this.botKey(serverId, accountId);
    const key = this.sessionKey(uid, botKey);
    let session = this.sessions.get(key);
    if (!session) {
      session = new BotSession(this, { uid, serverId, accountId, proxyId });
      this.sessions.set(key, session);
    } else if (proxyId !== undefined) {
      session.proxyId = proxyId || null;
    }
    return session;
  }

  // ---------------------------------------------------------------- commands

  async route(user, msg) {
    const uid = user.id;
    switch (msg.type) {
      case "account:create-offline": {
        const userData = this.store.getUser(uid);
        if (userData.accounts.length >= this.limits.maxAccounts) throw new UserError(`Account limit reached (${this.limits.maxAccounts}).`);
        const username = normalizeOfflineUsername(msg.username);
        if (userData.accounts.some((account) => account.type === "offline" && account.username.toLowerCase() === username.toLowerCase())) {
          throw new UserError("An offline account with that username already exists.");
        }
        const targetServer = msg.assignServerId ? this.getServer(uid, String(msg.assignServerId)) : null;
        if (msg.assignServerId && !targetServer) throw new UserError("That server no longer exists.");
        const account = {
          id: newId("acc"),
          type: "offline",
          name: normalizeAccountName(msg.name, username),
          username,
          status: "ready",
          createdAt: Date.now()
        };
        userData.accounts.push(account);
        if (targetServer) this.assignAccountToServer(uid, account, targetServer.id);
        this.store.save();
        this.addActivity(uid, { message: `Added offline account ${account.name}.`, type: "account" });
        this.broadcastSnapshot(uid);
        return this.publicAccount(account);
      }

      case "account:auth-start": {
        const kind = msg.kind === "bedrock" ? "bedrock" : "java";
        const userData = this.store.getUser(uid);
        let relinkAccount = null;
        if (msg.relinkAccountId) {
          relinkAccount = this.getAccount(uid, String(msg.relinkAccountId));
          if (!relinkAccount) throw new UserError("That account no longer exists.");
          if (relinkAccount.type !== kind) throw new UserError("Account type does not match.");
        } else if (userData.accounts.length >= this.limits.maxAccounts) {
          throw new UserError(`Account limit reached (${this.limits.maxAccounts}).`);
        }
        let assignServer = null;
        if (msg.assignServerId) {
          assignServer = this.getServer(uid, String(msg.assignServerId));
          if (!assignServer) throw new UserError("That server no longer exists.");
          if (!this.accountSupportsEdition({ type: kind }, assignServer.edition)) {
            throw new UserError(`A ${kind} account cannot join a ${assignServer.edition === "java" ? "Java" : "Bedrock"} server.`);
          }
        }
        for (const pending of this.pending.values()) {
          if (pending.uid === uid && !pending.cancelled && pending.relinkAccountId === (relinkAccount?.id || null)) {
            if (pending.status === "starting" || pending.status === "waiting") throw new UserError("A Microsoft sign-in is already in progress.");
          }
        }
        const authId = newId("auth");
        const pending = {
          id: authId,
          uid,
          kind,
          name: relinkAccount ? relinkAccount.name : normalizeAccountName(msg.name, ""),
          relinkAccountId: relinkAccount?.id || null,
          assignServerId: assignServer?.id || null,
          cacheKey: newId("ms"),
          status: "starting",
          code: null,
          verificationUri: "https://www.microsoft.com/link",
          expiresAt: null,
          error: null,
          cancelled: false,
          createdAt: Date.now()
        };
        this.pending.set(authId, pending);
        this.broadcastSnapshot(uid);
        this.runMicrosoftAuth(pending).catch((error) => this.log("Auth flow error:", formatError(error)));
        return { authId };
      }

      case "account:auth-cancel": {
        const pending = this.pending.get(String(msg.authId || ""));
        if (!pending || pending.uid !== uid) return true;
        pending.cancelled = true;
        pending.cancelledAt = Date.now();
        this.pending.delete(pending.id);
        this.broadcastSnapshot(uid);
        return true;
      }

      case "account:delete": {
        const userData = this.store.getUser(uid);
        const account = this.getAccount(uid, String(msg.accountId || ""));
        if (!account) throw new UserError("Account not found.");
        for (const pending of this.pending.values()) {
          if (pending.uid === uid && pending.relinkAccountId === account.id) {
            pending.cancelled = true;
            this.pending.delete(pending.id);
          }
        }
        for (const server of [...userData.servers]) {
          if (!server.accountIds?.includes(account.id)) continue;
          this.removeBot(uid, server.id, account.id);
          server.accountIds = server.accountIds.filter((id) => id !== account.id);
        }
        userData.accounts = userData.accounts.filter((item) => item.id !== account.id);
        this.deleteAuthCache(uid, account.cacheKey);
        this.store.save();
        this.addActivity(uid, { message: `Removed account ${account.name}.`, type: "account" });
        this.broadcastSnapshot(uid);
        return true;
      }

      case "server:create": {
        const userData = this.store.getUser(uid);
        if (userData.servers.length >= this.limits.maxServers) throw new UserError(`Server limit reached (${this.limits.maxServers}).`);
        const edition = msg.edition === "bedrock" ? "bedrock" : "java";
        const { address, port } = normalizeAddress(msg.address, msg.port);
        const version = this.validateVersion(edition, msg.version);
        const accountIds = this.validateAccountIds(uid, msg.accountIds, edition);
        const proxyId = this.validateProxyId(uid, msg.proxyId);
        const name = normalizeAccountName(msg.name, serverNameFromAddress(address));
        const server = {
          id: newId("srv"),
          name,
          address,
          port: port || null,
          edition,
          version,
          accountIds,
          defaultProxyId: proxyId,
          createdAt: Date.now()
        };
        userData.servers.push(server);
        const defaults = normalizeBotSettings(msg.settings || {}, DEFAULT_BOT_SETTINGS);
        for (const accountId of accountIds) this.ensureConfig(uid, this.botKey(server.id, accountId), defaults);
        this.store.save();
        this.addActivity(uid, { message: `Added server ${server.name} (${server.address}).`, type: "server", serverId: server.id });

        let connected = 0;
        const errors = [];
        if (msg.connect) {
          for (const accountId of accountIds) {
            try {
              await this.connectBot(user, server, accountId, proxyId);
              connected += 1;
            } catch (error) {
              errors.push(error.message);
            }
          }
        }
        this.broadcastSnapshot(uid);
        return { server, connected, errors };
      }

      case "server:update": {
        const userData = this.store.getUser(uid);
        const server = this.getServer(uid, String(msg.serverId || ""));
        if (!server) throw new UserError("Server not found.");
        const edition = msg.edition === "bedrock" || msg.edition === "java" ? msg.edition : server.edition;
        const { address, port } = msg.address !== undefined || msg.port !== undefined
          ? normalizeAddress(msg.address !== undefined ? msg.address : server.address, msg.port !== undefined ? msg.port : server.port)
          : { address: server.address, port: server.port };
        let version = msg.version !== undefined ? cleanLine(msg.version, 24) || "auto" : server.version;
        if (edition !== server.edition && (version === "auto" || (edition === "java" ? !JAVA_VERSIONS.includes(version) : !BEDROCK_VERSIONS.includes(version)))) {
          version = "auto";
        }
        version = this.validateVersion(edition, version);
        const accountIds = msg.accountIds !== undefined ? this.validateAccountIds(uid, msg.accountIds, edition) : [...(server.accountIds || [])];
        const defaultProxyId = msg.defaultProxyId !== undefined ? this.validateProxyId(uid, msg.defaultProxyId) : server.defaultProxyId;
        const name = msg.name !== undefined ? normalizeAccountName(msg.name, server.name) : server.name;

        const connectionChanged = server.address !== address || (server.port || null) !== (port || null) || server.edition !== edition || server.version !== version;
        const removed = (server.accountIds || []).filter((id) => !accountIds.includes(id));
        const added = accountIds.filter((id) => !(server.accountIds || []).includes(id));
        const restart = [];

        for (const accountId of removed) this.removeBot(uid, server.id, accountId);

        for (const accountId of accountIds) {
          const botKey = this.botKey(server.id, accountId);
          const session = this.sessions.get(this.sessionKey(uid, botKey));
          if (connectionChanged && session) {
            const active = session.desiredOnline || ["connecting", "online", "reconnecting"].includes(session.state);
            if (active) restart.push({ accountId, proxyId: session.proxyId, reconnects: session.reconnects });
            session.desiredOnline = false;
            session.stop();
          }
        }

        Object.assign(server, { name, address, port: port || null, edition, version, accountIds, defaultProxyId });
        for (const accountId of added) this.ensureConfig(uid, this.botKey(server.id, accountId));
        this.store.save();
        this.addActivity(uid, { message: `Updated server ${server.name}.`, type: "server", serverId: server.id });

        const errors = [];
        for (const item of restart) {
          try {
            const session = this.session(uid, server.id, item.accountId, item.proxyId);
            session.reconnects = item.reconnects;
            this.setDesired(uid, session.botId, { online: true, proxyId: item.proxyId });
            session.desiredOnline = true;
            session.start().catch((error) => this.log("Reconnect failed:", formatError(error)));
          } catch (error) {
            errors.push(error.message);
          }
        }
        this.broadcastSnapshot(uid);
        return { server, errors };
      }

      case "server:delete": {
        const userData = this.store.getUser(uid);
        const server = this.getServer(uid, String(msg.serverId || ""));
        if (!server) throw new UserError("Server not found.");
        for (const accountId of server.accountIds || []) this.removeBot(uid, server.id, accountId);
        userData.servers = userData.servers.filter((item) => item.id !== server.id);
        this.store.save();
        this.addActivity(uid, { message: `Deleted server ${server.name}.`, type: "server" });
        this.broadcastSnapshot(uid);
        return true;
      }

      case "server:probe": {
        const edition = msg.edition === "bedrock" ? "bedrock" : "java";
        const { address, port } = normalizeAddress(msg.address, msg.port);
        if (edition === "bedrock") {
          return { edition, supportedVersion: null, reportedVersion: null, message: "Pick Latest for Bedrock. Automatic detection is for Java servers." };
        }
        const version = msg.version && JAVA_VERSIONS.includes(msg.version) ? msg.version : "auto";
        let detected;
        try {
          detected = await detectJavaServer({ address, port: port || 25565, version });
        } catch (error) {
          throw new UserError(`Could not reach that server: ${humanizeConnectionError(error)}`);
        }
        const { info, reportedVersion, supportedVersion } = detected;
        const players = info?.players ? { online: info.players.online ?? null, max: info.players.max ?? null } : null;
        return {
          edition,
          host: address,
          port: port || 25565,
          motd: cleanLine(chatComponentToText(info?.description), 120),
          reportedVersion,
          supportedVersion,
          protocol: detected.protocol,
          players,
          latency: info?.latency ?? null
        };
      }

      case "proxy:create": {
        const userData = this.store.getUser(uid);
        if (userData.proxies.length >= this.limits.maxProxies) throw new UserError(`Proxy limit reached (${this.limits.maxProxies}).`);
        const { address, port } = normalizeAddress(msg.host, msg.port);
        if (!port) throw new UserError("Enter the proxy port.");
        const name = normalizeAccountName(msg.name, `${address}:${port}`);
        const username = cleanLine(msg.username, 128);
        const password = typeof msg.password === "string" ? msg.password.slice(0, 256) : "";
        const proxy = {
          id: newId("prx"),
          name,
          host: address,
          port,
          username,
          passwordEnc: password ? this.box.encrypt(password) : "",
          createdAt: Date.now()
        };
        userData.proxies.push(proxy);
        this.store.save();
        this.addActivity(uid, { message: `Added proxy ${proxy.name}.`, type: "proxy" });
        this.broadcastSnapshot(uid);
        return this.publicProxy(proxy);
      }

      case "proxy:delete": {
        const userData = this.store.getUser(uid);
        const proxy = this.getProxy(uid, String(msg.proxyId || ""));
        if (!proxy) throw new UserError("Proxy not found.");
        userData.proxies = userData.proxies.filter((item) => item.id !== proxy.id);
        for (const server of userData.servers) {
          if (server.defaultProxyId === proxy.id) server.defaultProxyId = null;
        }
        this.store.save();
        this.addActivity(uid, { message: `Removed proxy ${proxy.name}.`, type: "proxy" });
        this.broadcastSnapshot(uid);
        return true;
      }

      case "proxy:test": {
        const proxy = this.getProxy(uid, String(msg.proxyId || ""));
        if (!proxy) throw new UserError("Proxy not found.");
        const result = await this.testProxy(proxy);
        return result;
      }

      case "bot:connect": {
        const server = this.getServer(uid, String(msg.serverId || ""));
        const account = this.getAccount(uid, String(msg.accountId || ""));
        if (!server || !account) throw new UserError("Server or account not found.");
        const proxyId = msg.proxyId !== undefined ? this.validateProxyId(uid, msg.proxyId) : server.defaultProxyId;
        await this.connectBot(user, server, account.id, proxyId);
        return this.session(uid, server.id, account.id, proxyId).serialize();
      }

      case "bot:disconnect": {
        const serverId = String(msg.serverId || "");
        const accountId = String(msg.accountId || "");
        if (!this.getServer(uid, serverId) || !this.getAccount(uid, accountId)) throw new UserError("Server or account not found.");
        this.disconnectBot(uid, serverId, accountId);
        return true;
      }

      case "server:connect-all": {
        const server = this.getServer(uid, String(msg.serverId || ""));
        if (!server) throw new UserError("Server not found.");
        const started = [];
        const errors = [];
        for (const accountId of server.accountIds || []) {
          try {
            await this.connectBot(user, server, accountId, server.defaultProxyId);
            started.push(accountId);
          } catch (error) {
            errors.push(error.message);
          }
        }
        return { started, errors };
      }

      case "server:disconnect-all": {
        const server = this.getServer(uid, String(msg.serverId || ""));
        if (!server) throw new UserError("Server not found.");
        let count = 0;
        for (const accountId of server.accountIds || []) {
          if (this.disconnectBot(uid, server.id, accountId)) count += 1;
        }
        return { disconnected: count };
      }

      case "bot:chat": {
        const session = this.requireSession(uid, msg);
        return { message: session.sendChat(msg.message) };
      }

      case "bot:select-slot": {
        const session = this.requireSession(uid, msg);
        session.selectSlot(msg.slot);
        return true;
      }

      case "bot:use-item": {
        const session = this.requireSession(uid, msg);
        session.useHeldItem();
        return true;
      }

      case "bot:settings": {
        const server = this.getServer(uid, String(msg.serverId || ""));
        const account = this.getAccount(uid, String(msg.accountId || ""));
        if (!server || !account || !(server.accountIds || []).includes(account.id)) throw new UserError("Server or account not found.");
        const botKey = this.botKey(server.id, account.id);
        const oldConfig = this.getBotConfig(uid, botKey);
        const nextConfig = normalizeBotSettings(msg.settings || {}, oldConfig);
        const userData = this.store.getUser(uid);
        userData.botConfigs[botKey] = nextConfig;
        this.store.save();
        const session = this.sessions.get(this.sessionKey(uid, botKey));
        if (session) session.applyConfig(oldConfig);
        this.addActivity(uid, {
          message: `Updated settings for ${account.name} on ${server.name}.`,
          type: "settings",
          botId: botKey,
          serverId: server.id
        });
        this.broadcastSnapshot(uid);
        return nextConfig;
      }

      case "server:test": {
        return { ok: true, time: Date.now() };
      }

      default:
        throw new UserError("Unknown action.");
    }
  }

  requireSession(uid, msg) {
    const serverId = String(msg.serverId || "");
    const accountId = String(msg.accountId || "");
    const botKey = this.botKey(serverId, accountId);
    const session = this.sessions.get(this.sessionKey(uid, botKey));
    if (!session) throw new UserError("Connect the account first.");
    return session;
  }

  validateVersion(edition, rawVersion) {
    const version = cleanLine(rawVersion, 24) || "auto";
    if (version === "auto") return version;
    if (edition === "bedrock") {
      if (!BEDROCK_VERSIONS.includes(version)) throw new UserError(`Bedrock ${version} is not supported. Choose a version from the list.`);
    } else if (!JAVA_VERSIONS.includes(version)) {
      throw new UserError(`Java ${version} is not supported. Choose a version from the list.`);
    }
    return version;
  }

  validateAccountIds(uid, rawIds, edition) {
    const ids = Array.isArray(rawIds) ? [...new Set(rawIds.map(String))] : [];
    if (ids.length > 100) throw new UserError("Too many accounts on one server.");
    for (const id of ids) {
      const account = this.getAccount(uid, id);
      if (!account) throw new UserError("One of the selected accounts no longer exists.");
      if (!this.accountSupportsEdition(account, edition)) {
        throw new UserError(`${account.name} cannot connect to a ${edition === "java" ? "Java" : "Bedrock"} server.`);
      }
    }
    return ids;
  }

  assignAccountToServer(uid, account, rawServerId) {
    const server = this.getServer(uid, String(rawServerId || ""));
    if (!server) throw new UserError("That server no longer exists.");
    if (!this.accountSupportsEdition(account, server.edition)) {
      throw new UserError(`${account.name} cannot connect to a ${server.edition === "java" ? "Java" : "Bedrock"} server.`);
    }
    if (!Array.isArray(server.accountIds)) server.accountIds = [];
    if (!server.accountIds.includes(account.id)) {
      server.accountIds.push(account.id);
      this.ensureConfig(uid, this.botKey(server.id, account.id));
      this.store.save();
    }
    return server;
  }

  accountSupportsEdition(account, edition) {
    if (edition === "bedrock") return ["bedrock", "offline"].includes(account.type);
    return ["java", "offline"].includes(account.type);
  }

  validateProxyId(uid, rawProxyId) {
    if (rawProxyId == null || rawProxyId === "") return null;
    const proxy = this.getProxy(uid, String(rawProxyId));
    if (!proxy) throw new UserError("That proxy no longer exists.");
    return proxy.id;
  }

  async connectBot(user, server, accountId, proxyId = null) {
    const uid = user.id;
    const account = this.getAccount(uid, accountId);
    if (!account) throw new UserError("Account not found.");
    if (!(server.accountIds || []).includes(accountId)) throw new UserError("Add this account to the server first.");
    if (!this.accountSupportsEdition(account, server.edition)) {
      throw new UserError(`${account.name} cannot connect to a ${server.edition === "java" ? "Java" : "Bedrock"} server.`);
    }
    if (account.status !== "ready") throw new UserError("This account is not signed in yet.");
    const key = this.sessionKey(uid, this.botKey(server.id, accountId));
    const existing = this.sessions.get(key);
    if (existing && (existing.desiredOnline || ["connecting", "online", "reconnecting"].includes(existing.state))) {
      return existing;
    }
    if (this.countActive(uid) >= this.limits.maxConnections) {
      throw new UserError(`Active connection limit reached (${this.limits.maxConnections}). Disconnect a bot first.`);
    }
    const resolvedProxyId = proxyId || server.defaultProxyId || null;
    if (resolvedProxyId && !this.getProxy(uid, resolvedProxyId)) throw new UserError("That proxy no longer exists.");

    const session = this.session(uid, server.id, accountId, resolvedProxyId);
    session.reconnects = 0;
    session.retryAttempt = 0;
    session.desiredOnline = true;
    this.setDesired(uid, session.botId, { online: true, proxyId: resolvedProxyId });
    session.start().catch((error) => this.log("Session error:", formatError(error)));
    return session;
  }

  disconnectBot(uid, serverId, accountId) {
    const botKey = this.botKey(serverId, accountId);
    const key = this.sessionKey(uid, botKey);
    const session = this.sessions.get(key);
    const proxyId = session?.proxyId ?? this.store.getUser(uid).desired?.[botKey]?.proxyId ?? null;
    this.setDesired(uid, botKey, { online: false, proxyId });
    if (!session) return false;
    const wasActive = session.desiredOnline || ["connecting", "online", "reconnecting"].includes(session.state);
    session.desiredOnline = false;
    session.stop();
    return wasActive;
  }

  removeBot(uid, serverId, accountId) {
    const botKey = this.botKey(serverId, accountId);
    const key = this.sessionKey(uid, botKey);
    const session = this.sessions.get(key);
    if (session) {
      session.desiredOnline = false;
      session.stop({ shutdown: true });
      this.sessions.delete(key);
    }
    const user = this.store.getUser(uid);
    delete user.desired[botKey];
    delete user.botConfigs[botKey];
    delete user.chat[botKey];
    this.store.save();
  }

  // ---------------------------------------------------------------- Microsoft auth

  async runMicrosoftAuth(pending) {
    const uid = pending.uid;
    const authDir = posixPath(this.authRoot, shortHash(uid));
    fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
    let flow;
    try {
      flow = new Authflow(
        pending.cacheKey,
        authDir,
        { flow: "live", authTitle: Titles.MinecraftNintendoSwitch, deviceType: "Nintendo" },
        (code) => {
          if (pending.cancelled) return;
          pending.status = "waiting";
          pending.code = code.user_code;
          pending.verificationUri = code.verification_uri || "https://www.microsoft.com/link";
          pending.expiresAt = Date.now() + (Number(code.expires_in) || 900) * 1000;
          this.broadcastSnapshot(uid);
        }
      );
      let learnedUsername = "";
      if (pending.kind === "java") {
        const result = await flow.getMinecraftJavaToken({ fetchProfile: true });
        if (!result?.profile?.name) throw new Error("This Microsoft account does not own Minecraft: Java Edition.");
        learnedUsername = cleanLine(result.profile.name, 32);
      } else {
        await flow.getMsaToken();
      }
      if (pending.cancelled) {
        this.deleteAuthCache(uid, pending.cacheKey);
        return;
      }

      const user = this.store.getUser(uid);
      if (pending.relinkAccountId) {
        const existing = this.getAccount(uid, pending.relinkAccountId);
        if (!existing) {
          this.deleteAuthCache(uid, pending.cacheKey);
          this.pending.delete(pending.id);
          this.broadcastSnapshot(uid);
          return;
        }
        const oldCacheKey = existing.cacheKey;
        existing.cacheKey = pending.cacheKey;
        if (learnedUsername) existing.username = learnedUsername;
        if (pending.kind === "bedrock" && learnedUsername) existing.username = learnedUsername;
        this.store.save();
        if (oldCacheKey && oldCacheKey !== pending.cacheKey) this.deleteAuthCache(uid, oldCacheKey);
        this.pending.delete(pending.id);
        this.addActivity(uid, { message: `Refreshed Microsoft sign-in for ${existing.name}.`, type: "account" });
        this.broadcastSnapshot(uid);
        return;
      }

      if (user.accounts.length >= this.limits.maxAccounts) throw new UserError(`Account limit reached (${this.limits.maxAccounts}).`);
      const account = {
        id: newId("acc"),
        type: pending.kind,
        name: pending.name || learnedUsername || (pending.kind === "bedrock" ? "Bedrock account" : "Java account"),
        username: learnedUsername || pending.name || "Microsoft account",
        cacheKey: pending.cacheKey,
        status: "ready",
        createdAt: Date.now()
      };
      user.accounts.push(account);
      if (pending.assignServerId) {
        const targetServer = this.getServer(uid, pending.assignServerId);
        if (targetServer && this.accountSupportsEdition(account, targetServer.edition)) {
          this.assignAccountToServer(uid, account, targetServer.id);
        }
      }
      this.store.save();
      this.pending.delete(pending.id);
      this.addActivity(uid, { message: `Linked ${pending.kind === "java" ? "Java" : "Bedrock"} account ${account.name}.`, type: "account" });
      this.broadcastSnapshot(uid);
    } catch (error) {
      this.deleteAuthCache(uid, pending.cacheKey);
      if (pending.cancelled) return;
      pending.status = "error";
      pending.error = humanizeAuthError(error);
      pending.code = null;
      this.broadcastSnapshot(uid);
    }
  }

  deleteAuthCache(uid, cacheKey) {
    if (!cacheKey) return;
    const dir = posixPath(this.authRoot, shortHash(uid));
    const prefix = crypto.createHash("sha1").update(cacheKey, "binary").digest("hex").slice(0, 6) + "_";
    try {
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith(prefix)) fs.rmSync(posixPath(dir, name), { force: true });
      }
    } catch {}
  }

  // ---------------------------------------------------------------- proxy test

  async testProxy(proxy) {
    const password = this.box.decrypt(proxy.passwordEnc);
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const socket = net.createConnection({ host: proxy.host, port: proxy.port });
      let stage = "greeting";
      let buffer = Buffer.alloc(0);
      let settled = false;

      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (error) reject(new UserError(error));
        else resolve(result);
      };
      const timer = setTimeout(() => finish("Proxy test timed out."), 9000);
      const fail = (message) => finish(typeof message === "string" ? message : "Proxy test failed.");

      socket.on("error", (error) => fail(humanizeConnectionError(error)));
      socket.on("close", () => {
        if (!settled) fail("Proxy closed the connection during the test.");
      });
      socket.on("connect", () => {
        const methods = proxy.username ? [0x00, 0x02] : [0x00];
        socket.write(Buffer.from([0x05, methods.length, ...methods]));
      });
      socket.on("data", (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (stage === "greeting") {
          if (buffer.length < 2) return;
          const [version, method] = buffer;
          buffer = buffer.subarray(2);
          if (version !== 0x05) return fail("That server is not a SOCKS5 proxy.");
          if (method === 0xff) return fail("The proxy rejected all sign-in methods.");
          if (method === 0x02) {
            if (!proxy.username) return fail("The proxy requires a username and password.");
            stage = "auth";
            const user = Buffer.from(proxy.username, "utf8");
            const pass = Buffer.from(password || "", "utf8");
            if (user.length > 255 || pass.length > 255) return fail("Proxy credentials are too long.");
            socket.write(Buffer.concat([Buffer.from([0x01, user.length]), user, Buffer.from([pass.length]), pass]));
            return;
          }
          if (method !== 0x00) return fail("The proxy uses an unsupported sign-in method.");
          finish(null, { ok: true, latencyMs: Date.now() - started, authRequired: false });
          return;
        }
        if (stage === "auth") {
          if (buffer.length < 2) return;
          const [, status] = buffer;
          if (status !== 0x00) return fail("The proxy rejected that username or password.");
          finish(null, { ok: true, latencyMs: Date.now() - started, authRequired: true });
        }
      });
    });
  }
}

function humanizeAuthError(error) {
  const text = formatError(error);
  if (/expired|code/i.test(text) && /token|device/i.test(text)) {
    return "The sign-in code expired. Start the Microsoft sign-in again.";
  }
  if (/invalid_grant|invalid_client|unauthorized|401|403/i.test(text)) {
    return "Microsoft rejected the sign-in. Start it again and enter the new code.";
  }
  if (/does not own|entitlement|profile/i.test(text)) {
    return "That Microsoft account does not own Minecraft: Java Edition.";
  }
  if (/timed? ?out|ETIMEDOUT|ENOTFOUND|fetch failed|network/i.test(text)) {
    return "Could not reach Microsoft. Check the runner's internet connection and try again.";
  }
  return text || "Microsoft sign-in failed. Try again.";
}
