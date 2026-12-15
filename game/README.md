# Add your Eaglercraft client

The launcher now defaults to the configured external Eaglercraft 26.2 client URL in `index.html`. This folder is optional for a same-origin client build you are authorized to host.

For full AFK control and chat relay, use a same-origin client here and include `../src/afk-bridge.js` before the game initializes. The default external URL is cross-origin and therefore view-only from the dashboard.

No Minecraft or Eaglercraft game assets are included in this repository.
