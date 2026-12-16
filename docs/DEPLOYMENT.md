# Deployment

AFK Manager has two parts:

1. **The dashboard** — static files (`index.html`, `src/`, `favicon.svg`, `manifest.webmanifest`).
2. **The cloud runner** — the Node.js service in `server/` that owns Minecraft connections.

Bots stay online after the browser tab closes because the **runner** keeps running. The dashboard can live anywhere; for 24/7 use, host the runner on an always-on machine or service.

## Option A — Docker on a VPS (recommended for 24/7)

Any small Linux VPS with Node.js 22+ or Docker works. The runner needs a persistent volume for `data/` so accounts, Microsoft token caches, settings and remembered online bots survive restarts and redeploys.

```bash
docker build -t afk-manager-runner .
docker volume create afk-data
docker run -d --name afk-manager \
  --restart unless-stopped \
  -p 3000:3000 \
  -v afk-data:/app/data \
  --env-file .env \
  afk-manager-runner
```

Put your production values in `.env` (see `.env.example`):

```dotenv
NODE_ENV=production
AFK_ALLOW_LOCAL_AUTH=0
AFK_SECRET=<long random string>
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
ALLOWED_ORIGINS=https://rediacted.github.io
```

Then open `http://YOUR_SERVER_IP:3000`. Put HTTPS in front of it (Caddy, Nginx, Cloudflare Tunnel, etc.) before signing in from other devices — browsers require secure WebSockets (`wss://`) from HTTPS dashboards.

Without Docker, run it directly with a process supervisor:

```bash
npm ci --omit=dev
cp .env.example .env    # edit values
npm start               # or: pm2 start server/index.js --name afk-manager
```

Keep `DATA_DIR` on a persistent disk and back up `data/runner.json`, `data/secret.key` (if generated) and `data/auth/` if you want to preserve Microsoft sign-in caches.

## Option B — Render Blueprint

The repository includes `render.yaml`:

- Docker web service, health check at `/api/health`.
- `NODE_ENV=production`, `AFK_ALLOW_LOCAL_AUTH=0`, generated `AFK_SECRET`.
- 1 GB persistent disk mounted at `/var/data` with `DATA_DIR=/var/data`.

Steps:

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository.
3. Set these environment variables when prompted (or later in the service's **Environment** tab):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `ALLOWED_ORIGINS` — for example `https://rediacted.github.io` if you use the GitHub Pages dashboard. The runner's own URL works automatically.
4. Deploy and wait for the health check to pass.
5. Open `https://YOUR-SERVICE.onrender.com` and sign in with your Supabase account.

**Important:** the Blueprint uses Render's paid **Starter** plan because always-on services and persistent disks are required to keep bots online 24/7. A free Render web service spins down after inactivity and wipes its local disk on restart/spin-down, which disconnects bots.

## Option C — GitHub Pages dashboard + separate runner

The workflow in `.github/workflows/pages.yml` copies only the static dashboard to GitHub Pages on pushes to `main`:

1. In the repository's **Settings → Pages**, choose **GitHub Actions** as the source.
2. Push to `main` or run the workflow manually.
3. Deploy the runner using Option A or B. Copy its public URL (for example `https://afk-runner.onrender.com`).
4. On the runner, add the Pages origin to `ALLOWED_ORIGINS`:
   `ALLOWED_ORIGINS=https://rediacted.github.io`
5. Open the Pages dashboard (`https://rediacted.github.io/afk-manager/`). After signing in, the setup screen asks for the runner URL — paste it and press **Connect runner**. You can also set `RUNNER_URL` in `src/config.js` before deploying Pages, or change it later under **Settings → Runner URL**.

Pages itself is static and cannot keep bots online; the runner does. If the runner is unreachable, the dashboard shows the last known state and keeps reconnecting; bots continue on the runner.

## Option D — GitHub Codespaces (free, temporary runner)

You can run the whole app in a GitHub Codespace if you do not have a server. This is **not 24/7 hosting** — it is a free way to run the runner in the cloud while you use it.

1. Open the repository on GitHub, click **Code → Codespaces → Create codespace on main** (or open `https://codespaces.new/rediacted/afk-manager`).
2. Wait for the container to build. The `.devcontainer` setup installs dependencies and starts the runner automatically on port `3000`.
3. In the **Ports** tab, open port `3000` in your browser (the forwarded `https://…-3000.app.github.dev` URL). Keep the port **Private** so only your GitHub account can open it.
4. Click **Continue with local preview**, add your accounts and servers, and connect. You can close the browser tab and the bot stays online while the codespace runs.

Limits you should know:

- A codespace stops after **30 minutes of inactivity** by default. You can raise your default idle timeout to at most **240 minutes** in GitHub **Settings → Codespaces → Default idle timeout**.
- Every codespace also stops after a **12-hour maximum lifetime**.
- Personal GitHub Free accounts include **120 core-hours per month** (about 60 hours on a 2-core machine) and 15 GB-month of storage.
- When a codespace stops, bots disconnect. When you open the codespace again, the runner starts automatically and bots marked online reconnect. Accounts, servers and Microsoft token caches stay in the codespace's `data/` folder (about 30 days for a stopped codespace).
- Local preview sign-in is enabled for the private port. Do not make the port public unless you set `AFK_ALLOW_LOCAL_AUTH=0` and use Supabase sign-in.

For a runner that stays online when every device is off, use Option A or B instead.

## Supabase setup

1. Create a Supabase project (or reuse the one configured in `src/config.js` and `.env.example`).
2. Copy the project URL and **publishable/anon key** into `src/config.js` (browser) and `SUPABASE_URL` / `SUPABASE_ANON_KEY` on the runner.
3. In **Authentication → URL Configuration**, add your dashboard URLs (local `http://localhost:3000`, Pages URL, runner URL) as Site/Redirect URLs.
4. Email confirmation may be enabled: confirm the email before signing in. Local preview (`AFK_ALLOW_LOCAL_AUTH=1`, development only) skips email sign-in.

Never put a Supabase `service_role` key or `AFK_SECRET` in `src/config.js` or any browser file.

## Verify deployment

```bash
curl https://YOUR-RUNNER/api/health
```

Expect JSON with `"ok": true`, `"service": "afk-manager-runner"`, `"localAuth": false`. Then open the dashboard, sign in, add an account and server, connect a bot, close the tab, wait a few minutes, and reopen the dashboard from another device or browser profile. The bot should still show **Online**.

## Updating

- Rebuild/redeploy the runner; the persistent volume keeps data.
- Bots marked as desired-online reconnect automatically after the runner comes back.
- If you change `AFK_SECRET`, previously saved proxy passwords can no longer be decrypted — re-enter those proxies.
