import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const require = createRequire(import.meta.url);
const mc = require("minecraft-protocol");
const nbt = require("prismarine-nbt");
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function waitFor(check, { timeout = 15000, interval = 100, label = "condition" } = {}) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

function createMinecraftTestServer(port) {
  const server = mc.createServer({ "online-mode": false, port, version: "1.20.4", motd: "AFK Manager Test Server", maxPlayers: 20 });
  const data = require("minecraft-data")(server.version);
  const loginPacket = data.loginPacket;
  const chats = [];

  server.on("playerJoin", (client) => {
    client.write("login", {
      ...loginPacket,
      enforceSecureChat: false,
      entityId: client.id,
      isHardcore: false,
      gameMode: 0,
      previousGameMode: 1,
      hashedSeed: [0, 0],
      maxPlayers: server.maxPlayers,
      viewDistance: 10,
      reducedDebugInfo: false,
      enableRespawnScreen: true,
      isDebug: false,
      isFlat: false
    });
    client.write("position", { x: 0, y: 256, z: 0, yaw: 0, pitch: 0, flags: 0x00 });
    client.write("update_health", { health: 20, food: 20, foodSaturation: 5 });
    client.write("system_chat", { content: nbt.comp({ text: nbt.string("Welcome to the test server") }), isActionBar: false });
    client.on("chat_message", (packet) => {
      chats.push(packet.message);
      client.write("system_chat", { content: nbt.comp({ text: nbt.string(`<${client.username}> ${packet.message}`) }), isActionBar: false });
    });
    client.on("chat", (packet) => {
      chats.push(packet.message);
      client.write("system_chat", { content: nbt.comp({ text: nbt.string(`<${client.username}> ${packet.message}`) }), isActionBar: false });
    });
  });

  return { server, chats };
}

class TestClient {
  constructor(url, token) {
    this.ws = new WebSocket(url);
    this.seq = 0;
    this.pending = new Map();
    this.snapshot = null;
    this.chats = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.once("open", () => this.ws.send(JSON.stringify({ type: "auth", token })));
      this.ws.on("message", (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === "snapshot") {
          this.snapshot = msg.state;
          resolve(this);
        }
        if (msg.type === "auth:error") reject(new Error(msg.error));
        if (msg.type === "response" && msg.reqId !== undefined && this.pending.has(msg.reqId)) {
          const { resolve: respond, reject: fail } = this.pending.get(msg.reqId);
          this.pending.delete(msg.reqId);
          if (msg.ok) respond(msg.data);
          else fail(new Error(msg.error));
        }
        if (msg.type === "chat") this.chats.push(msg);
        if (msg.type === "bot:update" && this.snapshot) this.snapshot.bots = msg.bots;
      });
      this.ws.once("error", reject);
    });
  }

  async command(type, payload = {}) {
    await this.ready;
    const reqId = `req-${++this.seq}`;
    return new Promise((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject });
      this.ws.send(JSON.stringify({ type, reqId, ...payload }));
      setTimeout(() => {
        if (this.pending.delete(reqId)) reject(new Error(`Command timed out: ${type}`));
      }, 10000);
    });
  }

  close() {
    return new Promise((resolve) => {
      if (this.ws.readyState === WebSocket.CLOSED) return resolve();
      this.ws.once("close", resolve);
      this.ws.close();
    });
  }
}

test("runner keeps a Minecraft bot online when the dashboard closes and reconnects after a kick", { timeout: 60000 }, async (t) => {
  const mcPort = await freePort();
  const runnerPort = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "afk-manager-test-"));
  const mcTest = createMinecraftTestServer(mcPort);
  const logs = [];
  const runner = spawn(process.execPath, ["server/index.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(runnerPort),
      HOST: "127.0.0.1",
      DATA_DIR: dataDir,
      NODE_ENV: "test",
      AFK_ALLOW_LOCAL_AUTH: "1",
      MAX_ACTIVE_CONNECTIONS: "2"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  runner.stdout.on("data", (chunk) => logs.push(String(chunk)));
  runner.stderr.on("data", (chunk) => logs.push(String(chunk)));

  t.after(async () => {
    runner.kill("SIGTERM");
    await new Promise((resolve) => {
      runner.once("exit", resolve);
      setTimeout(() => {
        runner.kill("SIGKILL");
        resolve();
      }, 4000);
    });
    try {
      mcTest.server.close();
    } catch {}
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  await waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${runnerPort}/api/health`);
    return response.ok;
  }, { label: "runner health" });

  const wsUrl = `ws://127.0.0.1:${runnerPort}/ws`;
  let client = new TestClient(wsUrl, "local:test-user");
  await client.ready;
  assert.equal(client.snapshot.runner.online, true);
  assert.equal(client.snapshot.proxies.length, 0);

  const account = await client.command("account:create-offline", { name: "Cloud Bot", username: "CloudBot" });
  assert.equal(account.username, "CloudBot");

  const created = await client.command("server:create", {
    name: "Local Test",
    address: "127.0.0.1",
    port: mcPort,
    edition: "java",
    version: "1.20.4",
    accountIds: [account.id],
    settings: { reconnectDelay: 5 },
    connect: true
  });
  const serverId = created.server.id;
  const botId = `${serverId}:${account.id}`;

  await waitFor(() => client.snapshot?.bots?.[botId]?.state === "online", { label: "bot online" });
  await waitFor(() => Object.keys(mcTest.server.clients).length === 1, { label: "Minecraft server connection" });

  await client.command("bot:chat", { serverId, accountId: account.id, message: "hello from cloud" });
  await waitFor(() => client.chats.some((event) => event.entry.message.includes("hello from cloud")), { label: "chat relay" });
  assert.ok(mcTest.chats.includes("hello from cloud"), "chat message reached the Minecraft server");

  // Close the dashboard socket. The bot process must stay connected.
  await client.close();
  await sleep(2500);
  assert.equal(Object.keys(mcTest.server.clients).length, 1, "bot stays connected after dashboard closes");

  // Reconnect the dashboard and confirm the session is still online.
  client = new TestClient(wsUrl, "local:test-user");
  await client.ready;
  assert.equal(client.snapshot.bots[botId].state, "online");
  assert.ok(client.snapshot.bots[botId].onlineSeconds >= 2);

  // Force a server-side disconnect while the dashboard is closed again. Auto-reconnect must rejoin.
  await client.close();
  const firstClient = Object.values(mcTest.server.clients)[0];
  firstClient.end("Test restart");
  await waitFor(() => Object.keys(mcTest.server.clients).length === 0, { timeout: 5000, label: "server disconnect" });
  await waitFor(() => Object.keys(mcTest.server.clients).length === 1, { timeout: 15000, label: "automatic reconnect" });

  client = new TestClient(wsUrl, "local:test-user");
  await client.ready;
  await waitFor(() => client.snapshot?.bots?.[botId]?.state === "online", { label: "bot back online" });
  assert.ok(client.snapshot.bots[botId].reconnects >= 1, "reconnect count is recorded");

  await client.command("bot:disconnect", { serverId, accountId: account.id });
  await waitFor(() => Object.keys(mcTest.server.clients).length === 0, { timeout: 4000, label: "manual disconnect" });

  // The websocket handler must reject an invalid sign-in token on a production-style runner.
  await client.close();
  const badClient = new TestClient(wsUrl, "not-a-valid-token");
  await assert.rejects(badClient.ready);
  badClient.ws.close();
}).catch((error) => {
  console.error(error);
  throw error;
});
