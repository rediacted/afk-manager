# Add your Eaglercraft client

Place an Eaglercraft 26.2 HTML client that you are authorized to host at `game/index.html`.

The manager loads this same-origin path by default and attempts to inject `../src/afk-bridge.js`. If the client page uses a Content Security Policy that blocks script injection, include the bridge script directly in the page before the game initializes.

No Minecraft or Eaglercraft game assets are included in this repository.
