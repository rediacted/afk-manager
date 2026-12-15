# AFK Manager

A free, open-source browser dashboard that launches the configured Eaglercraft 26.2 browser client and provides a session control panel.

> **v0.2.0 preview.** The dashboard and Supabase account UI are included. GitHub Pages downloads the latest bridge-enabled HighSix 26.2 HTML release and serves it under the manager's origin. The original Workers client remains available as a view-only option.

## Features

- Email/password sign-up and sign-in through Supabase Auth.
- Same-origin AFK-enabled HighSix 26.2 client, downloaded from its public build release during Pages deployment.
- One-click link to the original external Eaglercraft 26.2 client (view-only).
- User-controlled Start AFK and Stop controls, connected through a client-side `postMessage` bridge.
- Interactive live game view.
- Optional separate chat feed using the documented bridge event.
- GitHub Pages deployment workflow.
- MIT-licensed AFK Manager source code.

## Important limitations

1. GitHub Pages is static hosting. The game runs in the visitor's browser, so the game tab and device must remain awake. Closing the game tab or sleeping the device ends the session. AFK Manager does not keep running after the game is closed.
2. The AFK-enabled HighSix 26.2 build is downloaded from the public HighSix release and served under this same GitHub Pages origin. This lets the dashboard send explicit Start and Stop messages to the client bridge. The original Workers-hosted Eaglercraft page remains a separate view-only link.
3. The generated HighSix 26.2 HTML is fetched from the public HighSix Client release during Pages deployment; it is not committed to this repository. The original external Workers client is available as a view-only option.
4. The game chat is visible inside the live game view. A separate chat feed is not yet implemented because the Eaglercraft chat is rendered inside the game canvas; it needs a client-side chat event hook.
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

The manager's embedded launcher uses the AFK-enabled HighSix Client 26.2 build at `./game/highsix-client-26.2.html`, served from the same GitHub Pages origin. The HighSix source repository adds `addons/afk-manager.js`, which accepts manual Start/Stop messages from the manager. The original Workers URL (`https://eaglercraft-26-2-u1-cdn.u2471966200.workers.dev/eaglercraft-26.2-u1.html?v=u1`) is still available from the dashboard as a separate, view-only client.

### 3. Deploy with GitHub Pages

In the repository settings, open **Pages** and select **GitHub Actions** as the deployment source. The included workflow deploys the site on pushes to `main`.

### 4. Use it

1. Open the deployed Pages URL.
2. Create an account or sign in.
3. Open the embedded AFK-enabled HighSix 26.2 client and connect to your server.
4. Press **Start AFK** only where the server permits it; press **Stop** to end the helper.


## Separate chat feed integration

At the point where your client receives a chat line, dispatch:

```js
window.dispatchEvent(new CustomEvent("afk-manager:chat", {
  detail: "[Server] Example chat message"
}));
```

The bridge forwards this to the parent dashboard. The current HighSix add-on sends AFK state messages; the separate chat event hook still needs to be connected to the client's chat receive path.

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
