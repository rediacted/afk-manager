import crypto from "node:crypto";

export class UserError extends Error {}

export const DEFAULT_BOT_SETTINGS = Object.freeze({
  autoReconnect: true,
  reconnectDelay: 15,
  antiAfk: true,
  antiAfkInterval: 30,
  autoRespawn: true,
  autoEat: false,
  schedule: []
});

export function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function cleanLine(value, maxLength = 256) {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function stripMinecraftFormatting(value) {
  return String(value ?? "")
    .replace(/\u00a7[0-9a-fk-orx]/gi, "")
    .replace(/\u00a7./g, "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function chatComponentToText(component) {
  if (component == null) return "";
  if (typeof component === "string") {
    const trimmed = component.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.startsWith('"')) {
      try {
        return chatComponentToText(JSON.parse(trimmed));
      } catch {}
    }
    return stripMinecraftFormatting(component);
  }
  if (Array.isArray(component)) return component.map(chatComponentToText).filter(Boolean).join(" ");
  if (typeof component !== "object") return stripMinecraftFormatting(component);
  let out = "";
  if (typeof component.text === "string") out += component.text;
  if (typeof component.translate === "string") {
    out += component.translate + (Array.isArray(component.with) ? ` ${component.with.map(chatComponentToText).join(" ")}` : "");
  }
  if (component[""] != null) out += chatComponentToText(component[""]);
  if (Array.isArray(component.extra)) out += component.extra.map(chatComponentToText).join(" ");
  return stripMinecraftFormatting(out);
}

export function formatError(error) {
  if (!error) return "Unknown error";
  const message = typeof error === "string" ? error : error.message || String(error);
  return cleanLine(message.split("\n")[0], 260) || "Unknown error";
}

export function normalizeAddress(rawAddress, rawPort) {
  let address = cleanLine(rawAddress, 255).toLowerCase();
  if (!address) throw new UserError("Enter a server address.");
  address = address.replace(/^[a-z]+:\/\//, "").split("/")[0];
  let embeddedPort = null;
  if (address.startsWith("[")) {
    const match = address.match(/^\[([0-9a-f:]+)\](?::(\d+))?$/i);
    if (!match) throw new UserError("That server address is not valid.");
    address = match[1];
    if (match[2]) embeddedPort = Number(match[2]);
    if (!/^[0-9a-f:]+$/i.test(address)) throw new UserError("That server address is not valid.");
  } else {
    const colonCount = (address.match(/:/g) || []).length;
    if (colonCount > 1) throw new UserError("Enter the server address without a port, or put the port in the separate port field.");
    if (colonCount === 1) {
      const [host, portText] = address.split(":");
      address = host;
      if (portText) embeddedPort = Number(portText);
    }
    if (!/^[a-z0-9_.-]+$/.test(address) || address.length > 253 || address.startsWith(".") || address.endsWith(".") || address.includes("..")) {
      throw new UserError("That server address is not valid.");
    }
  }

  let port = null;
  if (rawPort !== undefined && rawPort !== null && String(rawPort).trim() !== "") {
    port = Number(rawPort);
  } else if (embeddedPort !== null) {
    port = embeddedPort;
  }
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new UserError("Port must be between 1 and 65535.");
  }
  return { address, port };
}

export function serverNameFromAddress(address) {
  const parts = String(address).split(".").filter(Boolean);
  let label = parts[0] || "Server";
  if (["play", "mc", "hub", "join"].includes(label) && parts[1]) label = parts[1];
  return (label.charAt(0).toUpperCase() + label.slice(1)).slice(0, 48);
}

export function normalizeOfflineUsername(value) {
  const username = cleanLine(value, 32);
  if (!/^[A-Za-z0-9_]{1,16}$/.test(username)) {
    throw new UserError("Minecraft usernames must be 1–16 letters, numbers, or underscores.");
  }
  return username;
}

export function normalizeAccountName(value, fallback = "") {
  return cleanLine(value, 48) || fallback;
}

export function normalizeBotSettings(input = {}, base = DEFAULT_BOT_SETTINGS) {
  const source = input && typeof input === "object" ? input : {};
  const merged = { ...DEFAULT_BOT_SETTINGS, ...(base || {}) };

  for (const key of ["autoReconnect", "antiAfk", "autoRespawn", "autoEat"]) {
    if (typeof source[key] === "boolean") merged[key] = source[key];
  }
  if (source.reconnectDelay !== undefined) merged.reconnectDelay = clampInt(source.reconnectDelay, 5, 300, merged.reconnectDelay);
  if (source.antiAfkInterval !== undefined) merged.antiAfkInterval = clampInt(source.antiAfkInterval, 10, 300, merged.antiAfkInterval);

  if (Array.isArray(source.schedule)) {
    const seen = new Set();
    merged.schedule = source.schedule
      .slice(0, 20)
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const command = cleanLine(item.command, 256);
        if (!command) return null;
        let id = typeof item.id === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(item.id) ? item.id : newId("cmd");
        if (seen.has(id)) id = newId("cmd");
        seen.add(id);
        return { id, command, intervalSec: clampInt(item.intervalSec, 5, 86400, 60), enabled: item.enabled !== false };
      })
      .filter(Boolean);
  } else if (Array.isArray(merged.schedule)) {
    merged.schedule = merged.schedule.slice(0, 20);
  } else {
    merged.schedule = [];
  }

  return {
    autoReconnect: Boolean(merged.autoReconnect),
    reconnectDelay: clampInt(merged.reconnectDelay, 5, 300, 15),
    antiAfk: Boolean(merged.antiAfk),
    antiAfkInterval: clampInt(merged.antiAfkInterval, 10, 300, 30),
    autoRespawn: Boolean(merged.autoRespawn),
    autoEat: Boolean(merged.autoEat),
    schedule: merged.schedule
  };
}

export function isFatalAuthMessage(message) {
  const text = String(message || "");
  return /invalid_grant|invalid_client|unauthorized|401|403|authentication failed|does not own minecraft|failed to obtain profile|failed to obtain minecraft|must specify|renew|re-link|relink|microsoft sign-in/i.test(text);
}

export function isFatalDisconnect(message) {
  const text = String(message || "");
  return /incompatible|unsupported version|outdated client|outdated server|unknown protocol|wrong version|failed to verify username|not authenticated|not premium|invalid session|banned|blacklisted/i.test(text);
}

export function humanizeConnectionError(error) {
  const text = formatError(error);
  const lower = text.toLowerCase();
  if (lower.includes("econnrefused")) return "Connection refused. Check the server address and port.";
  if (lower.includes("enotfound") || lower.includes("eai_again")) return "Server address was not found.";
  if (lower.includes("etimedout") || lower.includes("timeout") || lower.includes("timed out")) return "Connection timed out.";
  if (lower.includes("econnreset")) return "The server closed the connection.";
  if (lower.includes("unsupported version")) return "That Minecraft version is not supported by this runner.";
  if (lower.includes("invalid_grant") || lower.includes("microsoft") || lower.includes("authorization")) {
    return "Microsoft sign-in failed. Refresh this account's sign-in.";
  }
  return text;
}

export function clientIp(request) {
  return request.socket?.remoteAddress || "unknown";
}
