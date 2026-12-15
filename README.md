# AFK Manager

A free, open-source browser dashboard that launches the configured Eaglercraft 26.2 browser client and provides a session control panel.

> **v0.1.0 is an early preview.** The dashboard, account UI, same-origin game frame and AFK bridge are included. You must add a client build you are authorized to host and configure Supabase before accounts work. A separate chat feed requires a small hook in the client source.

## Features

- Email/password sign-up and sign-in through Supabase Auth.
- Eaglercraft 26.2 launch area using the requested external client URL, with an open-in-new-tab fallback.
- User-controlled Start AFK and Stop controls.
- Interactive live game view.
- Optional separate chat feed using the documented bridge event.
- GitHub Pages deployment workflow.
- MIT-licensed AFK Manager source code.

## Important limitations

1. GitHub Pages is static hosting. The game runs in the visitor's browser, so the game tab and device must remain awake. Closing the game tab or sleeping the device ends the session. AFK Manager does not keep running after the game is closed.
2. The configured game URL is cross-origin. It may display in an iframe if the game host permits embedding, but browser security prevents this dashboard from controlling it or reading chat. Same-origin hosting or cooperation from the game page is required.
3. No Minecraft/Eaglercraft client files are included; the dashboard points to the configured external 26.2 client.
4. The game chat is visible in the game itself. For a separate text feed, have the client emit the event shown below when it receives a chat line.
5. Java Edition support is not included in this browser-only preview. A Java session runner would require separate always-on hosting and its own account/authentication design.
6. Only use AFK automation on servers where it is permitted. This project does not bypass authentication, anti-cheat, bans or server rules.

## Setup

### 1. Configure accounts with Supabase

Create a Supabase project. In **Project Settings → API**, copy the project URL and the **publishable key**. Edit `src/config.js`:

```js
export const SUPABASE_URL = "https://YOUR_PROJECT.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY";
```

Never put a Supabase `service_role` key or any secret key in this browser project.

In **Authentication → URL Configuration**, set the Site URL to your deployed GitHub Pages URL and add that URL as an allowed Redirect URL. Depending on your Supabase settings, new users may need to confirm their email before signing in.

### 2. Launch Eaglercraft 26.2

The launcher defaults to:

`https://eaglercraft-26-2-u1-cdn.u2471966200.workers.dev/eaglercraft-26.2-u1.html?v=u1`

Use **Open Eaglercraft 26.2 here** to try the embedded view. If the host blocks embedding, use **Open in new tab**.

Because this client is on a different origin from GitHub Pages, browser security prevents AFK Manager from controlling its keyboard/game internals or reading its chat. The dashboard disables AFK controls until it detects a compatible same-origin bridge. To enable those features, the game must be served from the same origin with `src/afk-bridge.js` included, or the game page must implement a secure messaging bridge.

### 3. Deploy with GitHub Pages

In the repository settings, open **Pages** and select **GitHub Actions** as the deployment source. The included workflow deploys the site on pushes to `main`.

### 4. Use it

1. Open the deployed Pages URL.
2. Create an account or sign in.
3. Open the configured Eaglercraft 26.2 client and connect to your server. The external client works as a launcher/view only; AFK controls need a compatible bridge.
4. Press **Start AFK** only where the server permits it.
5. Press **Stop** to end the helper.

## Separate chat feed integration

At the point where your client receives a chat line, dispatch:

```js
window.dispatchEvent(new CustomEvent("afk-manager:chat", {
  detail: "[Server] Example chat message"
}));
```

The bridge forwards this to the parent dashboard. This is a documented integration point, not a claim that every Eaglercraft 26.2 build already emits it.

## Project structure

```
index.html
src/
  app.js
  afk-bridge.js
  config.js
  styles.css
game/
  README.md
.github/workflows/pages.yml
LICENSE
```

## License

AFK Manager's original code is licensed under MIT. That license does not cover Minecraft, Eaglercraft, or third-party assets added by the operator.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
