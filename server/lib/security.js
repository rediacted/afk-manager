import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function deriveKey(secret) {
  return crypto.scryptSync(String(secret), "afk-manager-runner-v1", 32);
}

export function createSecretBox(dataDir) {
  const keyFile = path.join(dataDir, "secret.key");
  let key;
  const envSecret = process.env.AFK_SECRET;

  if (envSecret && envSecret.length >= 16) {
    key = deriveKey(envSecret);
  } else {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    if (fs.existsSync(keyFile)) {
      key = Buffer.from(fs.readFileSync(keyFile, "utf8").trim(), "base64");
    } else {
      key = crypto.randomBytes(32);
      fs.writeFileSync(keyFile, key.toString("base64"), { mode: 0o600 });
    }
    if (key.length !== 32) key = crypto.createHash("sha256").update(key).digest();
  }

  return {
    encrypt(value) {
      if (value == null || value === "") return "";
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      const encrypted = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
    },
    decrypt(value) {
      if (!value) return "";
      const parts = String(value).split(".");
      if (parts.length !== 4 || parts[0] !== "v1") return "";
      try {
        const [, iv, tag, data] = parts;
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
        decipher.setAuthTag(Buffer.from(tag, "base64url"));
        return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
      } catch {
        return "";
      }
    }
  };
}

export function shortHash(value, length = 20) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, length);
}
