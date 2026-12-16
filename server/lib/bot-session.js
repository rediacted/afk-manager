import path from "node:path";
import { createRequire } from "node:module";
import {
  UserError,
  clampInt,
  cleanLine,
  stripMinecraftFormatting,
  chatComponentToText,
  formatError,
  humanizeConnectionError,
  isFatalAuthMessage,
  isFatalDisconnect,
  newId
} from "./util.js";
import { shortHash } from "./security.js";

const require = createRequire(import.meta.url);
const mineflayer = require("mineflayer");
const mc = require("minecraft-protocol");
const mcDataLoader = require("minecraft-data");
const { SocksClient } = require("socks");
const bedrock = require("bedrock-protocol");
const bedrockOptions = require("bedrock-protocol/src/options");
const { Titles } = require("prismarine-auth");

export const JAVA_VERSIONS = [...mineflayer.testedVersions].reverse();
export const JAVA_LATEST = mineflayer.latestSupportedVersion;
export const JAVA_OLDEST = mineflayer.oldestSupportedVersion;
export const BEDROCK_VERSIONS = Object.keys(bedrockOptions.Versions);
export const BEDROCK_LATEST = bedrockOptions.CURRENT_VERSION;

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

export async function detectJavaServer(server) {
  const version = JAVA_VERSIONS.includes(server.version) ? server.version : JAVA_LATEST;
  const info = await withTimeout(
    mc.ping({ host: server.address, port: server.port || 25565, version, closeTimeout: 4500 }),
    5500,
    "Server ping timed out"
  );
  const protocol = info?.version?.protocol;
  const match = mcDataLoader.versions.pc.find((entry) => entry.version === protocol);
  let supported = null;
  if (match) {
    supported = mineflayer.testedVersions.find((entry) => entry === match.minecraftVersion) || null;
  }
  if (!supported && info?.version?.name) {
    supported = JAVA_VERSIONS.find((entry) => String(info.version.name).includes(entry)) || null;
  }
  return {
    info,
    reportedVersion: match?.minecraftVersion || info?.version?.name || "Unknown",
    protocol: protocol ?? null,
    supportedVersion: supported
  };
}

export async function resolveJavaVersion(server) {
  if (server.version && server.version !== "auto") {
    if (!JAVA_VERSIONS.includes(server.version)) {
      throw new UserError(`Java ${server.version} is not supported. Choose a version from the server settings.`);
    }
    return server.version;
  }

  try {
    const detected = await detectJavaServer(server);
    if (detected.supportedVersion) return detected.supportedVersion;
    if (detected.reportedVersion && detected.reportedVersion !== "Unknown") {
      throw new UserError(
        `This server runs Minecraft ${detected.reportedVersion}. This runner supports Java ${JAVA_OLDEST}–${JAVA_LATEST}. Pick a supported version or update the runner.`
      );
    }
  } catch (error) {
    if (error instanceof UserError) throw error;
  }
  return JAVA_LATEST;
}

function kickReasonToText(reason) {
  if (reason == null) return "";
  if (typeof reason === "string") {
    const trimmed = reason.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.startsWith('"')) {
      try {
        return chatComponentToText(JSON.parse(trimmed));
      } catch {}
    }
    return stripMinecraftFormatting(reason);
  }
  return chatComponentToText(reason);
}

function isFood(engine, item) {
  if (!engine?.version || !item?.name) return false;
  try {
    const data = mcDataLoader(engine.version);
    return Boolean(data?.foodsByName?.[item.name]);
  } catch {
    return false;
  }
}

export class BotSession {
  constructor(manager, { uid, serverId, accountId, proxyId = null }) {
    this.manager = manager;
    this.uid = uid;
    this.serverId = serverId;
    this.accountId = accountId;
    this.botId = `${serverId}:${accountId}`;
    this.proxyId = proxyId || null;
    this.kind = null;
    this.engine = null;
    this.generation = 0;
    this.handledGeneration = -1;
    this.state = "offline";
    this.message = "Not connected";
    this.desiredOnline = false;
    this.manualStop = false;
    this.connectedAt = null;
    this.startedAt = null;
    this.nextRetryAt = null;
    this.reconnects = 0;
    this.retryAttempt = 0;
    this.retryTimer = null;
    this.connectTimer = null;
    this.errorTimer = null;
    this.antiAfkTimer = null;
    this.scheduleTimer = null;
    this.lastKick = null;
    this.lastError = null;
    this.attachedVersion = null;
    this.proxyName = null;
    this.antiAfkStep = 0;
    this.lastChatText = "";
    this.lastChatAt = 0;
    this.lastEatAttempt = 0;
    this.eating = false;
    this.scheduleLastRun = new Map();
    this.players = [];
    this.inventory = [];
    this.stats = this.emptyStats();
  }

  emptyStats() {
    return { ping: null, health: null, food: null, level: null, xp: null, position: null, block: null, heldSlot: 0, heldItem: null, version: null };
  }

  getConfig() {
    return this.manager.getBotConfig(this.uid, this.botId);
  }

  notify(immediate = false) {
    this.manager.notifyChange(this.uid, immediate);
  }

  armConnectTimeout(gen) {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => {
      this.connectTimer = null;
      if (gen !== this.generation || this.state === "online") return;
      this.lastError = "Connection timed out.";
      this.forceCloseEngine();
      this.onEngineClosed(gen, "Connection timed out.");
    }, 45000);
  }

  forceCloseEngine() {
    const engine = this.engine;
    const kind = this.kind;
    if (!engine) return;
    this.engine = null;
    this.kind = null;
    try {
      if (kind === "java") engine.quit("Connection closed");
      else engine.close();
    } catch {}
  }

  async start() {
    if (this.state === "connecting" || this.state === "online") return;
    this.clearLifecycleTimers();
    this.generation += 1;
    const gen = this.generation;
    this.handledGeneration = -1;
    this.manualStop = false;
    this.lastKick = null;
    this.lastError = null;
    this.nextRetryAt = null;
    this.startedAt = Date.now();
    this.state = "connecting";
    this.message = "Connecting…";
    this.notify(true);

    const server = this.manager.getServer(this.uid, this.serverId);
    const account = this.manager.getAccount(this.uid, this.accountId);
    if (!server || !account) {
      this.onEngineClosed(gen, "This server or account was removed.");
      return;
    }
    if (account.status !== "ready") {
      this.onEngineClosed(gen, "This account is not signed in yet.");
      return;
    }
    if (server.edition === "java" && !["java", "offline"].includes(account.type)) {
      this.onEngineClosed(gen, "Use a Java or offline account for a Java server.");
      return;
    }
    if (server.edition === "bedrock" && !["bedrock", "offline"].includes(account.type)) {
      this.onEngineClosed(gen, "Use a Bedrock or offline account for a Bedrock server.");
      return;
    }

    const proxy = this.proxyId ? this.manager.getProxyForConnection(this.uid, this.proxyId) : null;
    this.proxyName = proxy?.name || null;

    try {
      if (server.edition === "bedrock") await this.startBedrock(gen, server, account);
      else await this.startJava(gen, server, account, proxy);
    } catch (error) {
      if (gen !== this.generation) return;
      const message = humanizeConnectionError(error);
      this.lastError = message;
      this.forceCloseEngine();
      this.onEngineClosed(gen, message);
    }
  }

  async startJava(gen, server, account, proxy) {
    this.kind = "java";
    this.armConnectTimeout(gen);
    const version = await resolveJavaVersion(server);
    if (gen !== this.generation) return;

    const freshServer = this.manager.getServer(this.uid, this.serverId);
    const freshAccount = this.manager.getAccount(this.uid, this.accountId);
    if (!freshServer || !freshAccount) {
      this.onEngineClosed(gen, "This server or account was removed.");
      return;
    }
    this.attachedVersion = version;
    const port = freshServer.port || 25565;
    const cacheDir = path.join(this.manager.authRoot, shortHash(this.uid));
    const options = {
      host: freshServer.address,
      port,
      username: freshAccount.type === "offline" ? freshAccount.username : freshAccount.cacheKey || freshAccount.id,
      auth: freshAccount.type === "offline" ? "offline" : "microsoft",
      version,
      hideErrors: true,
      logErrors: false,
      respawn: true,
      checkTimeoutInterval: 30000,
      clientSettings: { viewDistance: 2, chatFlags: 0, chatColors: true, enableServerListing: true },
      brand: "vanilla"
    };

    if (freshAccount.type !== "offline") {
      options.profilesFolder = cacheDir;
      options.flow = "live";
      options.authTitle = Titles.MinecraftNintendoSwitch;
      options.deviceType = "Nintendo";
      options.onMsaCode = () => {
        if (gen !== this.generation) return;
        this.lastError = "Microsoft sign-in expired. Refresh this account's sign-in in Accounts.";
        this.forceCloseEngine();
        this.onEngineClosed(gen, this.lastError);
      };
    }

    if (proxy) {
      options.connect = (client) => {
        SocksClient.createConnection({
          proxy: {
            host: proxy.host,
            port: proxy.port,
            type: 5,
            userId: proxy.username || undefined,
            password: proxy.password || undefined
          },
          command: "connect",
          destination: { host: freshServer.address, port }
        })
          .then(({ socket }) => {
            client.setSocket(socket);
            client.emit("connect");
          })
          .catch((error) => client.emit("error", error));
      };
    }

    const engine = mineflayer.createBot(options);
    this.engine = engine;
    this.attachedVersion = version;

    engine.on("login", () => {
      if (gen !== this.generation || this.state !== "connecting") return;
      this.message = "Logging in…";
      this.notify();
    });

    engine.on("spawn", () => {
      if (gen !== this.generation) return;
      this.markOnline(gen, engine, freshAccount);
    });

    engine.on("messagestr", (message, position, _json, sender) => {
      if (gen !== this.generation) return;
      if (position === "game_info") return;
      const text = stripMinecraftFormatting(message);
      if (!text) return;
      this.pushChat(position === "chat" || sender ? "chat" : "system", text);
    });

    engine.on("kicked", (reason) => {
      if (gen !== this.generation) return;
      const text = kickReasonToText(reason);
      if (text) this.lastKick = text;
    });

    engine.on("death", () => {
      if (gen !== this.generation) return;
      this.manager.addActivity(this.uid, {
        message: `${this.accountLabel(freshAccount)} died on ${freshServer.name}.`,
        type: "death",
        botId: this.botId,
        serverId: this.serverId
      });
    });

    engine.on("health", () => {
      if (gen !== this.generation) return;
      if (this.getConfig().autoEat) this.tryAutoEat();
    });

    engine.on("error", (error) => {
      if (gen !== this.generation) return;
      this.handleEngineError(gen, error);
    });

    engine.on("end", (reason) => {
      if (gen !== this.generation) return;
      const text = this.lastKick || this.lastError || kickReasonToText(reason) || "Connection closed.";
      this.onEngineClosed(gen, text);
    });
  }

  async startBedrock(gen, server, account) {
    this.kind = "bedrock";
    this.armConnectTimeout(gen);
    const version = server.version && server.version !== "auto" ? server.version : BEDROCK_LATEST;
    if (!BEDROCK_VERSIONS.includes(version)) {
      throw new UserError(`Bedrock ${version} is not supported. Pick Latest in server settings.`);
    }
    const cacheDir = path.join(this.manager.authRoot, shortHash(this.uid));
    const client = bedrock.createClient({
      host: server.address,
      port: server.port || 19132,
      version,
      username: account.type === "offline" ? account.username : account.cacheKey || account.id,
      offline: account.type === "offline",
      profilesFolder: cacheDir,
      raknetBackend: "jsp-raknet",
      useRaknetWorkers: false,
      skipPing: true,
      connectTimeout: 20000,
      conLog: () => {},
      onMsaCode: () => {
        if (gen !== this.generation) return;
        this.lastError = "Microsoft sign-in expired. Refresh this account's sign-in in Accounts.";
        this.forceCloseEngine();
        this.onEngineClosed(gen, this.lastError);
      }
    });
    this.engine = client;
    this.attachedVersion = version;

    client.on("join", () => {
      if (gen !== this.generation || this.state !== "connecting") return;
      this.message = "Logging in…";
      this.notify();
    });

    client.on("spawn", () => {
      if (gen !== this.generation) return;
      this.markOnline(gen, client, account);
    });

    client.on("text", (packet) => {
      if (gen !== this.generation) return;
      const type = String(packet?.type || "chat");
      if (type === "popup" || type === "jukebox_popup" || type === "tip") return;
      let raw = packet?.message;
      if (!raw && Array.isArray(packet?.parameters)) raw = packet.parameters.join(" ");
      const text = stripMinecraftFormatting(raw);
      if (!text) return;
      this.pushChat(type === "chat" ? "chat" : "system", text);
    });

    client.on("kick", (packet) => {
      if (gen !== this.generation) return;
      const text = stripMinecraftFormatting(packet?.message);
      if (text) this.lastKick = text;
    });

    client.on("error", (error) => {
      if (gen !== this.generation) return;
      this.handleEngineError(gen, error);
    });

    client.on("close", () => {
      if (gen !== this.generation) return;
      const text = this.lastKick || this.lastError || "Connection closed.";
      this.onEngineClosed(gen, text);
    });
  }

  markOnline(gen, engine, account) {
    if (gen !== this.generation) return;
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
      this.errorTimer = null;
    }
    if (this.state === "online") return;

    this.state = "online";
    this.message = "Online";
    this.nextRetryAt = null;
    this.connectedAt = Date.now();
    this.retryAttempt = 0;
    this.lastError = null;
    this.lastKick = null;
    this.scheduleLastRun.clear();
    this.antiAfkStep = 0;

    const server = this.manager.getServer(this.uid, this.serverId);
    this.manager.addActivity(this.uid, {
      message: `${this.accountLabel(account)} joined ${server?.name || "the server"}.`,
      type: "join",
      botId: this.botId,
      serverId: this.serverId
    });

    const learnedName = cleanLine(engine?.username || engine?.profile?.name || "", 32);
    if (learnedName && account && account.type !== "offline" && account.username !== learnedName && this.kind === "bedrock") {
      this.manager.onAccountUsernameLearned(this.uid, account.id, learnedName);
    }

    this.startAntiAfk();
    this.startScheduler();
    if (this.getConfig().autoEat) setTimeout(() => this.tryAutoEat(), 1500);
    this.notify(true);
  }

  handleEngineError(gen, error) {
    const message = humanizeConnectionError(error);
    this.lastError = message;
    if (this.state === "online") return;
    if (this.errorTimer) clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => {
      this.errorTimer = null;
      if (gen !== this.generation || this.state === "online") return;
      this.forceCloseEngine();
      this.onEngineClosed(gen, this.lastError);
    }, 1200);
  }

  onEngineClosed(gen, rawReason) {
    if (gen !== this.generation) return;
    if (this.handledGeneration === gen && this.state !== "connecting") return;
    this.handledGeneration = gen;
    this.generation += 1;
    this.clearLifecycleTimers();
    this.stopAntiAfk();
    this.stopScheduler();
    this.engine = null;
    this.kind = null;
    this.connectedAt = null;
    this.players = [];
    this.inventory = [];
    this.stats = this.emptyStats();

    const config = this.getConfig();
    const reason = cleanLine(kickReasonToText(rawReason) || String(rawReason || "") || "Connection closed.", 220);
    const fatal = isFatalDisconnect(reason) || isFatalAuthMessage(reason);

    if (this.manualStop) {
      this.state = "offline";
      this.message = "Disconnected";
      this.nextRetryAt = null;
      this.notify(true);
      return;
    }

    const account = this.manager.getAccount(this.uid, this.accountId);
    const server = this.manager.getServer(this.uid, this.serverId);
    const accountName = this.accountLabel(account);
    const serverName = server?.name || "the server";

    if (!fatal && config.autoReconnect && this.desiredOnline) {
      this.retryAttempt = Math.min(this.retryAttempt + 1, 8);
      const delay = Math.min(300, Math.round(config.reconnectDelay * Math.pow(1.6, this.retryAttempt - 1)));
      this.reconnects += 1;
      this.state = "reconnecting";
      this.nextRetryAt = Date.now() + delay * 1000;
      this.message = `Reconnecting in ${delay}s`;
      this.manager.addActivity(this.uid, {
        message: `${accountName} disconnected from ${serverName}: ${reason} Reconnecting in ${delay}s.`,
        type: "reconnect",
        botId: this.botId,
        serverId: this.serverId
      });
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.desiredOnline && this.state === "reconnecting") this.start();
      }, delay * 1000);
    } else {
      this.state = fatal ? "error" : "offline";
      this.nextRetryAt = null;
      if (fatal) {
        this.message = isFatalAuthMessage(reason)
          ? reason
          : `${reason} Check the server version or connection settings.`;
      } else {
        this.message = reason.startsWith("Disconnected") ? reason : `Disconnected: ${reason}`;
      }
      if (this.desiredOnline) {
        this.desiredOnline = false;
        this.manager.setDesired(this.uid, this.botId, { online: false, proxyId: this.proxyId });
      }
      this.manager.addActivity(this.uid, {
        message: `${accountName} disconnected from ${serverName}: ${reason}`,
        type: fatal ? "error" : "disconnect",
        botId: this.botId,
        serverId: this.serverId
      });
    }
    this.notify(true);
  }

  clearLifecycleTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.errorTimer) clearTimeout(this.errorTimer);
    this.retryTimer = null;
    this.connectTimer = null;
    this.errorTimer = null;
  }

  stopAntiAfk() {
    if (this.antiAfkTimer) clearInterval(this.antiAfkTimer);
    this.antiAfkTimer = null;
  }

  stopScheduler() {
    if (this.scheduleTimer) clearInterval(this.scheduleTimer);
    this.scheduleTimer = null;
  }

  startAntiAfk() {
    this.stopAntiAfk();
    if (this.kind !== "java" || !this.engine) return;
    const config = this.getConfig();
    if (!config.antiAfk) return;
    const interval = clampInt(config.antiAfkInterval, 10, 300, 30) * 1000;
    this.antiAfkTimer = setInterval(() => this.runAntiAfk(), interval);
  }

  runAntiAfk() {
    if (this.state !== "online" || this.kind !== "java" || !this.engine?.entity) return;
    const engine = this.engine;
    const gen = this.generation;
    try {
      const step = this.antiAfkStep++ % 3;
      if (step === 0) {
        engine.swingArm("right");
      } else if (step === 1) {
        const yaw = (engine.entity.yaw || 0) + (Math.random() - 0.5) * 0.8;
        Promise.resolve(engine.look(yaw, engine.entity.pitch || 0, true)).catch(() => {});
        engine.swingArm("right");
      } else {
        engine.setControlState("jump", true);
        setTimeout(() => {
          if (gen !== this.generation || this.engine !== engine || this.state !== "online") return;
          try {
            engine.setControlState("jump", false);
          } catch {}
        }, 180);
        engine.swingArm("left");
      }
    } catch {}
  }

  startScheduler() {
    this.stopScheduler();
    this.scheduleTimer = setInterval(() => this.runScheduledCommands(), 1000);
  }

  runScheduledCommands() {
    if (this.state !== "online") return;
    const config = this.getConfig();
    const now = Date.now();
    for (const item of config.schedule || []) {
      if (!item.enabled) continue;
      const last = this.scheduleLastRun.get(item.id) ?? this.connectedAt ?? now;
      if (now - last < item.intervalSec * 1000) continue;
      this.scheduleLastRun.set(item.id, now);
      try {
        this.sendChat(item.command, { source: "schedule" });
      } catch {}
    }
  }

  tryAutoEat() {
    if (this.eating || this.kind !== "java" || this.state !== "online") return;
    const config = this.getConfig();
    if (!config.autoEat) return;
    const engine = this.engine;
    if (!engine || typeof engine.food !== "number" || engine.food > 14 || engine.health <= 0) return;
    if (Date.now() - this.lastEatAttempt < 12000) return;
    let items = [];
    try {
      items = engine.inventory.items().filter((item) => isFood(engine, item));
    } catch {
      return;
    }
    if (!items.length) return;

    this.lastEatAttempt = Date.now();
    this.eating = true;
    const gen = this.generation;
    const previousSlot = engine.quickBarSlot ?? 0;

    (async () => {
      try {
        const hotbarFood = items.find((item) => item.slot >= 36 && item.slot <= 44);
        let barIndex;
        if (hotbarFood) {
          barIndex = hotbarFood.slot - 36;
        } else {
          const source = items[0];
          const slots = engine.inventory.slots || [];
          let targetSlot = -1;
          for (let slot = 36; slot <= 44; slot++) {
            if (!slots[slot]) {
              targetSlot = slot;
              break;
            }
          }
          if (targetSlot === -1) targetSlot = 36 + previousSlot;
          await engine.moveSlotItem(source.slot, targetSlot);
          await new Promise((resolve) => setTimeout(resolve, 180));
          barIndex = targetSlot - 36;
        }
        if (gen !== this.generation || this.state !== "online" || this.engine !== engine) return;
        engine.setQuickBarSlot(barIndex);
        await new Promise((resolve) => setTimeout(resolve, 120));
        await engine.consume();
        this.manager.addActivity(this.uid, {
          message: `Auto Eat used ${items[0].displayName || items[0].name}.`,
          type: "macro",
          botId: this.botId,
          serverId: this.serverId
        });
      } catch {
        // Auto Eat is best-effort and never interrupts the connection.
      } finally {
        try {
          if (this.engine === engine) engine.setQuickBarSlot(previousSlot);
        } catch {}
        this.eating = false;
      }
    })();
  }

  pushChat(kind, text) {
    const message = cleanLine(text, 400);
    if (!message) return;
    const now = Date.now();
    if (message === this.lastChatText && now - this.lastChatAt < 180) return;
    this.lastChatText = message;
    this.lastChatAt = now;
    this.manager.addChat(this.uid, this.botId, { id: newId("msg"), at: now, kind, message });
  }

  sendChat(input, { source = "user" } = {}) {
    const message = cleanLine(input, 256);
    if (!message) throw new UserError("Type a message first.");
    if (this.state !== "online" || !this.engine) throw new UserError("Connect the account before sending chat.");
    if (this.kind === "java") {
      this.engine.chat(message);
    } else {
      this.engine.queue("text", {
        type: "chat",
        needs_translation: false,
        source_name: this.engine.username || "Player",
        xuid: "",
        platform_chat_id: "",
        filtered_message: "",
        message
      });
    }
    if (source === "user") {
      this.manager.addChat(this.uid, this.botId, { id: newId("msg"), at: Date.now(), kind: "sent", message });
    }
    return message;
  }

  selectSlot(slot) {
    const index = clampInt(slot, 0, 8, 0);
    if (this.state !== "online" || this.kind !== "java" || !this.engine) {
      throw new UserError("Connect a Java account to change the held item.");
    }
    this.engine.setQuickBarSlot(index);
    this.stats.heldSlot = index;
    this.notify(true);
  }

  useHeldItem() {
    if (this.state !== "online" || this.kind !== "java" || !this.engine) {
      throw new UserError("Connect a Java account to use items.");
    }
    if (!this.engine.heldItem) throw new UserError("Hold an item in your hotbar first.");
    this.engine.activateItem();
    this.notify(true);
  }

  applyConfig(oldConfig) {
    const config = this.getConfig();
    if (!config.autoReconnect && this.state === "reconnecting") {
      this.clearLifecycleTimers();
      this.state = "offline";
      this.message = "Auto-reconnect is off.";
      this.nextRetryAt = null;
      this.desiredOnline = false;
      this.manager.setDesired(this.uid, this.botId, { online: false, proxyId: this.proxyId });
      this.notify(true);
    }
    if (this.state === "online" && this.kind === "java") {
      if (!oldConfig || oldConfig.antiAfk !== config.antiAfk || oldConfig.antiAfkInterval !== config.antiAfkInterval) {
        this.startAntiAfk();
      }
    }
  }

  stop({ shutdown = false } = {}) {
    this.generation += 1;
    this.handledGeneration = this.generation;
    this.manualStop = true;
    this.clearLifecycleTimers();
    this.stopAntiAfk();
    this.stopScheduler();
    const engine = this.engine;
    const kind = this.kind;
    this.engine = null;
    this.kind = null;
    this.connectedAt = null;
    this.nextRetryAt = null;
    this.lastKick = null;
    this.lastError = null;
    this.players = [];
    this.inventory = [];
    this.stats = this.emptyStats();
    this.state = "offline";
    this.message = shutdown ? "Runner stopped" : "Disconnected";
    if (engine) {
      try {
        if (kind === "java") engine.quit("Disconnected from dashboard");
        else engine.close();
      } catch {}
    }
    if (!shutdown) this.notify(true);
  }

  accountLabel(account) {
    if (!account) return "Account";
    return account.name || account.username || "Account";
  }

  serialize({ full = false } = {}) {
    const account = this.manager.getAccount(this.uid, this.accountId);
    const server = this.manager.getServer(this.uid, this.serverId);
    const config = this.getConfig();
    const engine = this.engine;
    const online = this.state === "online" && engine;
    let ping = null;
    let health = null;
    let food = null;
    let level = null;
    let xp = null;
    let position = null;
    let block = null;
    let heldSlot = this.stats.heldSlot || 0;
    let heldItem = null;
    let version = this.attachedVersion || null;
    let players = [];
    let inventory = [];

    if (online && this.kind === "java") {
      try {
        ping = engine.player?.ping ?? null;
        health = Number.isFinite(engine.health) ? Math.round(engine.health * 10) / 10 : null;
        food = Number.isFinite(engine.food) ? Math.round(engine.food * 10) / 10 : null;
        level = engine.experience?.level ?? null;
        xp = engine.experience?.percentage ?? null;
        heldSlot = engine.quickBarSlot ?? 0;
        heldItem = engine.heldItem ? engine.heldItem.displayName || engine.heldItem.name : null;
        version = engine.version || version;
        if (engine.entity?.position) {
          const pos = engine.entity.position;
          position = { x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, z: Math.round(pos.z * 10) / 10 };
          const below = engine.blockAt?.(pos.offset(0, -1, 0));
          block = below?.name && below.name !== "air" ? below.displayName || below.name : null;
        }
        players = Object.values(engine.players || {})
          .map((player) => ({
            name: player.username,
            ping: Number.isFinite(player.ping) ? player.ping : null,
            gamemode: Number.isFinite(player.gamemode) ? player.gamemode : null,
            self: player.username === engine.username
          }))
          .sort((a, b) => Number(b.self) - Number(a.self) || a.name.localeCompare(b.name))
          .slice(0, 150);
        const slots = engine.inventory?.slots || [];
        inventory = [];
        for (let slot = 0; slot < slots.length && slot < 46; slot++) {
          const item = slots[slot];
          if (!item) continue;
          inventory.push({
            slot,
            name: item.name,
            displayName: item.displayName || item.name,
            count: item.count || 1
          });
        }
      } catch {}
    } else if (online && this.kind === "bedrock") {
      version = this.attachedVersion || version;
    }

    const runtime = {
      botId: this.botId,
      serverId: this.serverId,
      accountId: this.accountId,
      accountName: account?.name || account?.username || "Account",
      username: account?.username || "",
      accountType: account?.type || "offline",
      serverName: server?.name || "Server",
      serverAddress: server?.address || "",
      edition: server?.edition || "java",
      state: this.state,
      message: this.message,
      desiredOnline: this.desiredOnline,
      connectedAt: this.connectedAt,
      startedAt: this.startedAt,
      onlineSeconds: this.connectedAt ? Math.max(0, Math.floor((Date.now() - this.connectedAt) / 1000)) : 0,
      reconnects: this.reconnects,
      nextRetryAt: this.nextRetryAt,
      ping,
      health,
      food,
      level,
      xp,
      position,
      block,
      heldSlot,
      heldItem,
      version,
      players,
      inventory,
      proxyName: this.proxyName,
      settings: config
    };

    if (full) {
      runtime.chat = this.manager.getChat(this.uid, this.botId);
      const activity = this.manager.getActivity(this.uid);
      runtime.activity = activity.filter((entry) => entry.botId === this.botId).slice(0, 30);
    }
    return runtime;
  }
}
