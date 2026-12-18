# AFK Manager

A cloud Minecraft AFK client with a dark, purple dashboard inspired by afkclient.pro. Add your Java, Bedrock or offline accounts, connect them to servers, then close the browser tab — a small always-on **cloud runner** keeps every bot in the game.

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/rediacted/afk-manager)

> **Why it stays online:** the browser is only the control panel. Minecraft connections live inside the Node.js runner in `server/`, not in the page. Closing the tab, signing out, switching devices or locking your PC does not disconnect any bot. You only need the runner itself to keep running (locally, on a VPS or on an always-on host).

## Features

- **Runs without the tab open.** Bots are owned by the runner. The dashboard reconnects from any device and shows the live state.
- **Server folders.** Group accounts per server (Java or Bedrock), connect or disconnect the whole folder at once, and give each account its own bot.
- **Accounts.** Microsoft device-code sign-in for Java and Bedrock (no Microsoft password is ever requested), plus offline/cracked usernames. Refresh sign-in and delete accounts with their cached tokens.
- **Live console.** Read server chat, send messages and commands; chat history stays on the runner while the tab is closed.
- **Bot views.** Inventory (hotbar, main inventory, armor, off-hand, select slot, use held item), live stats (health, hunger, XP, ping, position, block, version, route, session), player list, per-account activity and settings.
- **AFK automation.** Auto-Reconnect with exponential backoff, Anti-AFK (swing, look, jump), Auto-Respawn, Auto Eat (Java) and scheduled chat commands.
- **SOCKS5 proxies for Java.** Username/password support; passwords are encrypted at rest with AES-256-GCM.
- **Desired-online resume.** After a runner restart, bots that should be online reconnect automatically.
- **Savable dashboard login.** Supabase email/password auth on the runner; local preview mode for development.
- **Deployment ready.** Railway Free plan (no card), Dockerfile, Render Blueprint (`render.yaml`), Fly.io config (`fly.toml`), Oracle Cloud Always Free cloud-init (`deploy/oracle/`), an auto-starting GitHub Codespaces dev container, and a static GitHub Pages workflow for the dashboard.

## How it works

```
Browser dashboard (landing + app)  ──HTTPS/WebSocket──▶  Cloud runner (server/)
                                                         ├─ mineflayer (Java)
                                                         ├─ bedrock-protocol (Bedrock)
                                                         ├─ prismarine-auth (Microsoft device code)
                                                         └─ data/runner.json + data/auth cache
```

- `server/index.js` serves this repository's static frontend and exposes `/api/health` and `/ws`.
- The WebSocket authenticates with a Supabase access token (or a local preview token when explicitly allowed).
- The runner stores accounts, server folders, proxies, bot configs, desired-online state, chat and activity in `data/runner.json`; proxy passwords are encrypted and Microsoft token caches live in `data/auth/`.
- Supported versions: Java `1.8.8` through `26.1` (auto-detect with Latest on Java), Bedrock up to `1.26.70`.

## Quick start (local)

Requires Node.js 22 or newer.

```bash
npm install
cp .env.example .env
# For local preview mode only, set AFK_ALLOW_LOCAL_AUTH=1 and NODE_ENV=development in .env
npm start
```

Open `http://localhost:3000`.

**No local install?** Open the repo in a GitHub Codespace with the badge above. The included `.devcontainer` installs dependencies and starts the runner on port `3000`; open the forwarded private URL and click **Continue with local preview**. Codespaces is free within GitHub's monthly quota but stops after idle time and has a 12-hour maximum session, so it is a temporary runner rather than 24/7 hosting. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#option-d--github-codespaces-free-temporary-runner).

- **Email sign-in:** uses Supabase Auth. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `src/config.js` and `.env` if you use your own Supabase project. New accounts may need to confirm their email first.
- **Local preview:** when `AFK_ALLOW_LOCAL_AUTH=1` (or outside production unless disabled), the sign-in dialog offers **Continue with local preview**. Data is stored under `local:preview` on that runner only.
- Add an account (**Add account** → Microsoft device code or offline username), create a **New server**, pick the accounts to include, and connect. Close the tab and reopen the dashboard — the bot is still online.

Run the automated runner test:

```bash
npm test
```

`test/runner.test.js` starts a real local Minecraft 1.20.4 server and runner, connects a bot, closes the dashboard WebSocket, confirms the bot stays online, relays chat, forces a kick and confirms auto-reconnect while the dashboard is still closed, then verifies manual disconnect and invalid-token rejection.

## Configuration

| Variable | Purpose |
| --- | --- |
| `PORT`, `HOST` | Runner HTTP/WebSocket port (default `3000`, `0.0.0.0`). |
| `DATA_DIR` | Persistent data folder (default `./data`). Must be on a persistent volume for 24/7 use. |
| `AFK_SECRET` | Secret used to encrypt proxy passwords. If empty, a key is generated at `data/secret.key`. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Runner-side Supabase project used to verify access tokens (`SUPABASE_PUBLISHABLE_KEY` is also accepted). |
| `AFK_ALLOW_LOCAL_AUTH` | `1` enables local preview sign-in. Set `0` in production. |
| `ALLOWED_ORIGINS` | Comma-separated browser origins allowed to open `/ws` when the dashboard is on another origin (for example `https://rediacted.github.io`). Same-origin requests to the runner are always allowed. |
| `MAX_ACTIVE_CONNECTIONS` | Simultaneous active bot connections per user (default `8`). |
| `MAX_ACCOUNTS`, `MAX_SERVERS`, `MAX_PROXIES` | Per-user limits (default `50` each). |

Public browser settings live in `src/config.js`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and optional `RUNNER_URL`. Never put a Supabase `service_role` key or runner secret in `src/` — everything there is public.

## Deploy for 24/7 use

Keeping bots online when every device is off requires an always-on host for the runner. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for step-by-step instructions.

- **No payment card?** Use the [Railway Free plan](docs/DEPLOYMENT.md#option-g--railway-free-plan-no-payment-card). It costs $0 within the $5 monthly credit, needs no card, and uses the included `Dockerfile` with a 0.5 GB volume at `/data`. Connected bots keep the service awake. New Railway accounts start on a 30-day Trial, and Railway does not switch them to Free by itself: choose **Downgrade to Free** at <https://railway.com/workspace/plans> and redeploy before the Trial ends to keep the runner and its volume. This repository's runner runs at `https://afk-manager-runner-production.up.railway.app`, and the GitHub Pages dashboard connects to it.
- **Other cheap hosts:** [Fly.io Free plan](docs/DEPLOYMENT.md#option-e--flyio-free-plan-easiest-cheap-always-on-host) uses the included `fly.toml` (about $3.84/month for a 512 MB Machine and 1 GB disk, covered by the $5 monthly credit with a card). [Oracle Cloud Always Free](docs/DEPLOYMENT.md#option-f--oracle-cloud-always-free-0month-vm) is $0/month with `deploy/oracle/cloud-init.yaml` (needs a card for sign-up and two open firewall ports).
- **Docker or VPS:** build the included `Dockerfile`, mount a persistent volume at `/app/data`, and restart automatically. `docker run -d --restart unless-stopped -p 3000:3000 -v afk-data:/app/data --env-file .env afk-manager`.
- **Render Blueprint:** `render.yaml` provisions a Docker web service with a 1 GB persistent disk mounted at `/var/data`. Always-on service + disk requires Render's **Starter** plan (paid); the free tier sleeps after inactivity and does not keep a disk. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `ALLOWED_ORIGINS` in the Render dashboard.
- **GitHub Pages dashboard only:** the included workflow deploys the landing page and dashboard to GitHub Pages. Pages cannot host Node.js, so enter your runner URL in **Settings → Runner URL** (or set `RUNNER_URL` in `src/config.js`). Add `https://rediacted.github.io` to the runner's `ALLOWED_ORIGINS`.
- **GitHub Codespaces (free, temporary):** the included `.devcontainer` installs dependencies and starts the runner automatically on port `3000`. Open the forwarded private URL and use local preview. Codespaces stops after 30 minutes idle by default (adjustable up to 240 minutes), stops after 12 hours at most, and has a limited monthly free quota; bots disconnect when it stops and reconnect when you open it again.

## Security and privacy

- AFK Manager never asks for a Microsoft password. Microsoft sign-in uses a one-time device code entered on Microsoft's own page; tokens are cached only on the runner and removed when the account is deleted.
- Proxy passwords are encrypted before being written to disk and are never returned to the browser.
- Delete an account to remove its cached tokens, chat history, bot configs and folder assignments.
- Set `AFK_ALLOW_LOCAL_AUTH=0` and a strong `AFK_SECRET` on any runner that other people can reach.
- Use AFK automation only on servers where it is allowed. AFK Manager does not bypass authentication, anti-cheat, bans, captchas or server rules.

## Project structure

```
index.html               Landing page + dashboard shell
src/
  app.js                 Dashboard controller (auth, routes, WebSocket, views, modals)
  config.js              Public Supabase + optional runner URL settings
  styles.css             Base design system + landing + auth/modal/toast styles
  dashboard.css          Dashboard layout, views, forms and responsive rules
server/
  index.js               Express static server + /api/health + /ws
  lib/
    auth.js              Supabase token verification + local preview rules
    bot-manager.js       Accounts, servers, proxies, commands, snapshots, auth flow
    bot-session.js       mineflayer / bedrock-protocol session + reconnect + automation
    security.js          AES-256-GCM secret box
    store.js             Atomic JSON store with debounce + corrupt-file backup
    util.js              Validation, settings normalisation, error helpers
test/runner.test.js      End-to-end runner integration test
docs/                    Deployment and first-run guides
.devcontainer/           GitHub Codespaces runner (Node 22, auto-start, port 3000)
Dockerfile, render.yaml  Always-on deployment files (Railway uses the Dockerfile + a /data volume)
fly.toml                 Fly.io Free plan config (always-on Machine + 1 GB volume)
deploy/oracle/           Oracle Cloud Always Free cloud-init script
```

## Limitations

- The runner must stay awake. Hosting tiers that sleep while a bot is connected or wipe their disk are not suitable for 24/7 AFK sessions. On Railway's Free plan, a connected bot keeps the service awake; without bots, it can sleep and wake on the next request.
- The automated test covers Java 1.20.4 end-to-end. Bedrock uses `bedrock-protocol` and is tested at the transport/join level, but full in-game Bedrock spawning has not been verified against a live third-party server. Microsoft device-code sign-in requires a real Microsoft account that owns Minecraft; it cannot be completed in automated local tests.
- Some servers hide their player list or restrict automation. Automation is best-effort and never guarantees a server will not kick you.

## License

AFK Manager's original code is licensed under the MIT License (`LICENSE`). That license does not cover Minecraft, Mojang or Microsoft services or assets.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
