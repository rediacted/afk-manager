# Deployment

AFK Manager has two parts:

1. **The dashboard** — static files (`index.html`, `src/`, `favicon.svg`, `manifest.webmanifest`).
2. **The cloud runner** — the Node.js service in `server/` that owns Minecraft connections.

Bots stay online after the browser tab closes because the **runner** keeps running. The dashboard can live anywhere; for 24/7 use, host the runner on an always-on machine or service.

## Cheapest always-on hosts (prices checked December 2026)

Prices are in USD and exclude tax. Railway's Free plan needs **no payment card**. Oracle Cloud, Fly.io and Render ask for a card when you sign up.

| Host | Real cost | Card needed | Why choose it |
| --- | --- | --- | --- |
| **Railway Free plan** | **$0/month within the $5 monthly credit** | No | Easiest no-card option. 0.5 GB RAM and a 0.5 GB disk at `/data`. Connected bots keep the service awake. See Option G. |
| **Oracle Cloud Always Free** | **$0/month, forever** | Yes, for sign-up | Lowest long-term cost. 1 GB AMD micro VM or ARM VM (2 OCPU / 12 GB total allowance, if capacity exists). More setup: create a VM and open two firewall ports. See Option F. |
| **Fly.io Free plan** | **$0/month within the $5 monthly credit** | Yes | One 512 MB Machine + 1 GB disk costs about $3.84/month, covered by the $5 credit. Above $5/month it moves to pay-as-you-go. See Option E. |
| **Render Starter** | About $7.25/month | Yes | No server setup. Uses `render.yaml`. See Option B. |
| **Google Cloud e2-micro** | About $3.65/month (IPv4 address) | Yes | Free VM, but the external IPv4 address is billed and setup is more complex. |

If you have no payment card, pick **Railway Free plan** (Option G). If you can add a card and want $0/month forever, pick **Oracle Cloud Always Free** (Option F). If you want the easiest card-based deploy that stays inside a monthly credit, pick **Fly.io** (Option E).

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
3. Deploy the runner using Option A, B, E, F or G. Copy its public URL (for example `https://afk-manager-runner-production.up.railway.app` or `https://YOUR_APP.fly.dev`).
4. On the runner, make sure the Pages origin is allowed:
   `ALLOWED_ORIGINS=https://rediacted.github.io` (the Railway, Fly.io and Oracle setups below set this for you).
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

For a runner that stays online when every device is off, use Option A, B, E, F or G instead.

## Option E — Fly.io Free plan (easiest cheap always-on host)

The repository includes `fly.toml`: one always-on `shared-cpu-1x` Machine with 512 MB RAM, a 1 GB persistent volume at `/data`, a health check at `/api/health`, and no auto-stop. Fly's Free plan gives **$5 of usage every month** after you add a payment card. This setup uses about **$3.84/month**, so the credit covers it. If usage passes $5 in a month, the account moves to pay-as-you-go and keeps running.

**Add a card before you rely on it.** Without a card, Fly gives a one-time $1 trial credit for 7 days and stops every Machine after 5 minutes of running.

1. Create a Fly.io account at <https://fly.io/app/sign-up/?plan=free> and add a payment card in **Billing** to unlock the $5 monthly credit.
2. Install the Fly CLI:
   ```bash
   curl -L https://fly.io/install.sh | sh
   ```
3. Log in:
   ```bash
   fly auth login
   ```
4. In the repository folder, edit `fly.toml` if needed:
   - This repository's `fly.toml` uses `app = "afk-manager"`. If that name is already taken on Fly.io, change it to a unique name.
   - Set `primary_region` near your Minecraft server (`iad`, `ewr`, `lhr`, `fra`, `ams`, etc.).
   - The `YOUR_APP_NAME` and `YOUR_REGION` values in step 5 must exactly match `app` and `primary_region` in `fly.toml`.
5. Create the app, the volume and the secret, then deploy one Machine:
   ```bash
   fly apps create YOUR_APP_NAME
   fly volumes create afk_data --region YOUR_REGION --size 1 --yes
   fly secrets set AFK_SECRET="$(openssl rand -hex 32)" -a YOUR_APP_NAME
   fly deploy --ha=false
   ```
   `--ha=false` is important: it keeps one Machine instead of two, so the cost stays under the $5 credit. The explicit `fly volumes create` command reserves the 1 GB volume; `initial_size = "1gb"` in `fly.toml` also lets Fly create it on the first deploy if you skip that command. Create the volume in the same region as `primary_region`.
6. Check the runner:
   ```bash
   curl https://YOUR_APP_NAME.fly.dev/api/health
   ```
   Expect `"ok":true`, `"service":"afk-manager-runner"` and `"localAuth":false`. The app has its own HTTPS and WebSocket support, so no domain or reverse proxy is needed.
7. Connect the GitHub Pages dashboard as described in Option C, or set `RUNNER_URL` in `src/config.js` and push to `main`. This repository's dashboard is connected to the Railway runner instead. If you deploy your own Fly app, set `RUNNER_URL` to your Fly URL.

Notes: `ALLOWED_ORIGINS=https://rediacted.github.io` is already set in `fly.toml`. Volume snapshots are enabled by default and their first 10 GB each month are free. Fly is billed by the second while the Machine runs. With a card on file the Machine never stops; without one, the trial limit stops it after 5 minutes.

## Option F — Oracle Cloud Always Free ($0/month VM)

Oracle Cloud's Always Free tier includes compute VMs that stay free with no end date. A small Ubuntu VM can run the runner with Docker. Sign-up needs a mobile number and a payment card for identity checks; Always Free resources are not charged unless you upgrade your account.

1. Create an account at <https://signup.cloud.oracle.com/>. Pick a **home region** near your Minecraft server, because Always Free compute instances must run there.
2. In the Oracle Cloud console, create a **Compute instance**:
   - Image: **Ubuntu 24.04** (or 22.04).
   - Shape: **VM.Standard.E2.1.Micro** (Always Free, 1 GB RAM), or **VM.Standard.A1.Flex** with 1 OCPU / 6 GB (Always Free ARM allowance, subject to capacity).
   - Keep **Assign a public IPv4 address** enabled and download or select your SSH key.
   - Open **Show advanced options → Management → Initialization script** (cloud-init) and paste the complete contents of [`deploy/oracle/cloud-init.yaml`](../deploy/oracle/cloud-init.yaml).
3. After the instance is running, open its subnet's **Default Security List** (or its network security group) and add two **Ingress** rules so the dashboard and HTTPS certificate work:
   - Source `0.0.0.0/0`, protocol **TCP**, destination port **80**.
   - Source `0.0.0.0/0`, protocol **TCP**, destination port **443**.
4. Wait 3–8 minutes for the first Docker build. Then check:
   ```bash
   curl https://YOUR_PUBLIC_IP.sslip.io/api/health
   ```
   For example, if your VM's public IP is `203.0.113.5`, use `https://203.0.113.5.sslip.io`. Expect `"ok":true`, `"service":"afk-manager-runner"` and `"localAuth":false`. The cloud-init script installs Docker, starts the runner on `127.0.0.1:3000`, starts Caddy for automatic HTTPS, sets `ALLOWED_ORIGINS=https://rediacted.github.io`, and creates a random `AFK_SECRET`.
5. Connect the GitHub Pages dashboard as described in Option C, using `https://YOUR_PUBLIC_IP.sslip.io` as the runner URL. You can also open **Settings → Runner URL** in the dashboard, or set `RUNNER_URL` in `src/config.js` and push to `main`.

The cloud-init file is small because it only installs Docker and runs the files in [`deploy/oracle/`](../deploy/oracle/): `start.sh` (firewall, swap, `.env` and first start), `compose.yaml` (runner + Caddy) and `Caddyfile`.

If the health check does not respond after a few minutes, connect with `ssh ubuntu@YOUR_PUBLIC_IP` and check:

```bash
sudo cat /var/log/afk-start.log
cd /opt/afk-manager && sudo docker compose logs --tail=50
```

The usual cause is that ports 80/443 are still blocked in the OCI security list or in the VM firewall. Caddy retries the HTTPS certificate automatically once the ports are reachable.

## Option G — Railway Free plan (no payment card)

The repository's live runner uses Railway: <https://afk-manager-runner-production.up.railway.app>. Railway needs no payment card. It has two stages:

- **Trial (first 30 days):** one-time $5 of credit, up to 1 GB RAM, no sleeping. New accounts start here. This repository's workspace is on the Trial.
- **Free plan:** $5 of credit every month, 1 project with up to 3 services, up to 0.5 GB RAM and 1 vCPU per service, one 0.5 GB volume, and a free `*.up.railway.app` domain.

**Switch to Free before the Trial ends.** Railway does not move Trial accounts to Free by themselves. After 30 days pass, or when the Trial credit is spent, the services stop. Go to <https://railway.com/workspace/plans>, choose **Downgrade to Free** (or upgrade to Hobby), then redeploy (`railway redeploy` or `railway up --detach`). Railway deletes volumes made by Trial accounts 30 days after the Trial credit expires, so switch before then. If you need the saved accounts and settings, keep a copy of `/data/runner.json` and `/data/auth/`.

On the Free plan, services sleep after 5–10 minutes without outbound traffic. A bot that holds a Minecraft connection sends traffic, so it keeps the service awake. When no bot is online, the runner can sleep and the next request wakes it. The first request after sleep can be slow or return a 502; reload or wait a few seconds. The dashboard retries automatically. When the $5 is used, the service stops until the next month; check usage in the Railway dashboard.

Railway charges $10 per GB of RAM a month, $20 per vCPU a month, $0.15 per GB of volume a month, and $0.05 per GB of outbound traffic. It bills by the minute while the service is awake. A small number of bots usually fits in the $5 credit, but many bots can use it early. The service has 0.5 GB RAM. This repository sets `MAX_ACTIVE_CONNECTIONS=4` on the live runner to keep memory and usage low. Raise or lower it in the service variables if you need more or fewer bots.

Limited Trial and Free accounts without a paid subscription have some outbound port limits (mostly mail, SSH and proxy ports). In a test from the live runner, Java Minecraft port `25565`, Bedrock UDP port `19132` and HTTPS `443` all worked. If a connection fails, try verification at <https://railway.com/verify> (connect GitHub) or use the Hobby plan.

Steps with the CLI:

1. Install the Railway CLI and log in. The login shows a code to enter at <https://railway.com/activate>:
   ```bash
   curl -fsSL cli.new | sh
   export PATH="$HOME/.railway/bin:$PATH"
   railway login --browserless
   ```
2. Create the project, the service and the volume:
   ```bash
   railway init --name afk-manager
   railway add --service afk-manager-runner
   railway volume add --mount-path /data
   ```
3. Set the service variables. `RAILWAY_RUN_UID=0` lets the container write to the volume: Railway mounts volumes as `root`, and the Docker image runs as `node`.
   ```bash
   railway variable set \
     NODE_ENV=production \
     PORT=3000 \
     DATA_DIR=/data \
     AFK_ALLOW_LOCAL_AUTH=0 \
     ALLOWED_ORIGINS=https://rediacted.github.io \
     RAILWAY_RUN_UID=0 \
     MAX_ACTIVE_CONNECTIONS=4 \
     --skip-deploys
   openssl rand -hex 32 | railway variable set AFK_SECRET --stdin --skip-deploys
   ```
4. Make the public domain and deploy:
   ```bash
   railway domain --port 3000
   railway up --detach
   ```
   `railway domain` prints the URL (for example `https://YOUR-SERVICE.up.railway.app`). Keep the target port at `3000` to match `PORT=3000` and the Dockerfile.
5. Check the runner and the logs:
   ```bash
   curl https://YOUR-SERVICE.up.railway.app/api/health
   railway logs -n 50
   ```
   Expect `"ok":true`, `"service":"afk-manager-runner"` and `"localAuth":false`. The volume is mounted at `/data`, so accounts, settings, chat history and Microsoft token caches stay there across restarts and deploys. In the service settings, set the healthcheck path to `/api/health` so Railway waits for the app during future deploys.
6. Connect the GitHub Pages dashboard as described in Option C, or set `RUNNER_URL` in `src/config.js` and push to `main`. This repository is currently connected to `https://afk-manager-runner-production.up.railway.app`.

You can also deploy from the Railway dashboard: choose **New Project → Deploy from GitHub repo**, add a volume at `/data`, and set the same variables. Railway builds the included `Dockerfile`. Do not add a Docker `VOLUME` line to the Dockerfile; Railway rejects it and uses Railway volumes instead.

Notes:

- Railway gives a free `*.up.railway.app` domain. Custom domains and cron jobs need the paid Hobby plan ($5/month).
- The Free plan is enough for one runner and a few bots. Check **Usage** in the Railway dashboard to see the credit left.
- To deploy from GitHub on each push after the first CLI deploy, connect the repo: `railway service source connect --repo OWNER/REPO --branch main --service afk-manager-runner`.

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
