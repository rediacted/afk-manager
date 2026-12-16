import crypto from "node:crypto";

const DEFAULT_SUPABASE_URL = "https://luckkaurfnawrqukvvtz.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_ji2NRUqcga__Z79GzrkynQ_wj6e-VNR";

export function createAuthenticator() {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_KEY;
  const allowLocalAuth =
    process.env.AFK_ALLOW_LOCAL_AUTH === "1" ||
    (process.env.AFK_ALLOW_LOCAL_AUTH !== "0" && process.env.NODE_ENV !== "production");
  const cache = new Map();

  async function verifySupabase(token) {
    const cacheKey = crypto.createHash("sha256").update(token).digest("hex");
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.user;

    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return null;
    const user = await response.json();
    if (!user?.id) return null;
    const result = { id: String(user.id), email: user.email || user.user_metadata?.email || "", local: false };
    if (cache.size > 500) cache.clear();
    cache.set(cacheKey, { user: result, expiresAt: Date.now() + 5 * 60 * 1000 });
    return result;
  }

  return {
    allowLocalAuth,
    supabaseUrl,
    async authenticate(token) {
      if (typeof token !== "string" || token.length < 3 || token.length > 4096) return null;
      if (token.startsWith("local:")) {
        if (!allowLocalAuth) return null;
        const id = token.slice(6);
        if (!/^[A-Za-z0-9_-]{1,48}$/.test(id)) return null;
        return { id: `local:${id}`, email: "Local preview", local: true };
      }
      try {
        return await verifySupabase(token);
      } catch {
        return null;
      }
    }
  };
}
