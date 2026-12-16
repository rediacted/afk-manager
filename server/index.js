import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocketServer } from "ws";
import { createAuthenticator } from "./lib/auth.js";
import { BotManager, RUNNER_VERSION } from "./lib/bot-manager.js";
import { BEDROCK_LATEST, JAVA_LATEST, JAVA_OLDEST, JAVA_VERSIONS, BEDROCK_VERSIONS } from "./lib/bot-session.js";
import { createStore } from "./lib/store.js";

try {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile();
} catch {}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const publicDir = projectRoot;
const dataDir = path.resolve(process.env.DATA_DIR || path.join(projectRoot, "data"));
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "0.0.0.0";

const store = createStore(dataDir);
const authenticator = createAuthenticator();
const manager = new BotManager({ store, authenticator, dataDir });

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.get("/api/health", (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    service: "afk-manager-runner",
    version: RUNNER_VERSION,
    startedAt: manager.startedAt,
    uptimeSeconds: Math.floor((Date.now() - manager.startedAt) / 1000),
    localAuth: authenticator.allowLocalAuth,
    auth: "supabase",
    limits: manager.limits,
    supported: {
      java: { versions: JAVA_VERSIONS, latest: JAVA_LATEST, oldest: JAVA_OLDEST },
      bedrock: { versions: BEDROCK_VERSIONS.slice(0, 18), latest: BEDROCK_LATEST }
    }
  });
});

app.use("/api", (req, res) => {
  res.status(404).json({ ok: false, error: "Not found" });
});

const staticOptions = {
  etag: true,
  lastModified: true,
  setHeaders(res, filePath) {
    if (/\.(?:html|css|js)$/i.test(filePath)) res.setHeader("Cache-Control", "no-cache");
  }
};

app.use("/src", express.static(path.join(publicDir, "src"), staticOptions));
app.use("/game", express.static(path.join(publicDir, "game"), staticOptions));
app.use("/assets", express.static(path.join(publicDir, "assets"), staticOptions));
app.get(["/", "/index.html"], (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(publicDir, "index.html"));
});
app.get("/favicon.svg", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(path.join(publicDir, "favicon.svg"));
});
app.get("/manifest.webmanifest", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(publicDir, "manifest.webmanifest"));
});

app.use((req, res) => {
  res.status(404).type("text/plain").send("Not found");
});

const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)
  .map((value) => {
    if (value === "*") return "*";
    try {
      return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`).origin.toLowerCase();
    } catch {
      return "";
    }
  })
  .filter(Boolean);

function isOriginAllowed(req) {
  if (!allowedOrigins.length || allowedOrigins.includes("*")) return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = String(req.headers.host || "").split(",")[0].trim().toLowerCase();
  const forwardedHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim().toLowerCase();
  const originHost = url.host.toLowerCase();
  if ((host && originHost === host) || (forwardedHost && originHost === forwardedHost)) return true;
  return allowedOrigins.includes(url.origin.toLowerCase());
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 128 * 1024 });

wss.on("connection", (ws, req) => {
  if (!isOriginAllowed(req)) {
    try { ws.close(1008, "Origin not allowed"); } catch {}
    return;
  }
  manager.attachWebSocket(ws);
});

server.listen(port, host, () => {
  manager.start();
  console.log(`AFK Manager runner ${RUNNER_VERSION} listening on http://${host}:${port}`);
  console.log(`Data folder: ${dataDir}`);
  console.log(`Active connection limit: ${manager.limits.maxConnections}`);
  if (!authenticator.allowLocalAuth) console.log("Local preview auth: disabled (Supabase sign-in required)");
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[runner] ${signal} received, shutting down…`);
  try {
    manager.stop();
  } catch (error) {
    console.error("[runner] Stop error:", error.message);
  }
  try {
    wss.close();
  } catch {}
  server.close(() => {
    store.flush();
    process.exit(0);
  });
  setTimeout(() => {
    store.flush();
    process.exit(0);
  }, 3500).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("uncaughtException", (error) => {
  console.error("[runner] Uncaught exception:", error);
});
process.on("unhandledRejection", (error) => {
  console.error("[runner] Unhandled rejection:", error);
});
