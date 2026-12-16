# First-run checklist

## Runner

- [ ] Node.js 22+ installed, or deploy with `Dockerfile` / `render.yaml` (use an always-on plan with a persistent disk for 24/7).
- [ ] `npm install` completed (uses the `jsp-raknet` override for Bedrock).
- [ ] `.env` created from `.env.example`; `NODE_ENV=production`, `AFK_ALLOW_LOCAL_AUTH=0`, strong `AFK_SECRET`.
- [ ] Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or keep the included public project defaults).
- [ ] `DATA_DIR` points to persistent storage (volume mounted at `/app/data` for Docker, `/var/data` for Render).
- [ ] If using the GitHub Pages dashboard, add its origin (for example `https://rediacted.github.io`) to `ALLOWED_ORIGINS`.
- [ ] `npm start` works and `http://localhost:3000/api/health` returns `"ok": true`.
- [ ] HTTPS/WSS is configured in front of the runner before using it from other devices.

## Dashboard

- [ ] `src/config.js` has the Supabase URL and publishable key.
- [ ] Optional: set `RUNNER_URL` in `src/config.js`, or leave it empty and paste the runner URL on the setup screen / in **Settings → Runner URL**.
- [ ] Supabase Auth redirect URLs include the dashboard URLs.
- [ ] Sign in works (or local preview works when `AFK_ALLOW_LOCAL_AUTH=1` in development).

## First bot

- [ ] Add an account: Microsoft device-code sign-in for Java/Bedrock, or an offline username for cracked servers.
- [ ] Create a server folder with the right edition, address, port and version (use **Detect** for Java).
- [ ] Select the accounts for the folder and save with **Connect selected accounts**.
- [ ] Confirm the account badge says **Online**, chat appears under **Console**, and stats/inventory/players update.
- [ ] Close the browser tab completely. Wait a few minutes. Reopen the dashboard (or open it on another device): the bot should still be **Online**.
- [ ] Optional: configure Auto-Reconnect, Anti-AFK, Auto-Respawn, Auto Eat and scheduled commands under the account's **Settings** tab.
- [ ] Optional: add a SOCKS5 proxy under **Proxies** and select it as the default proxy for a Java folder.

## Safety

- [ ] Use AFK automation only where the server allows it.
- [ ] Do not share dashboard logins; every user's data is isolated by their Supabase user ID (or `local:preview` in local mode).
- [ ] Back up `data/` if you need to preserve accounts and proxy configs.
