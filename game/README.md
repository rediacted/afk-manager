# `game/` is retired

Earlier versions of AFK Manager loaded a browser Eaglercraft client from this folder. The project is now a real cloud client: Minecraft connections run inside the Node.js runner in `server/`, so bots stay online when the browser tab is closed.

Nothing here is required. The runner still serves `/game` as an empty static path for backwards compatibility, but the new dashboard does not load a browser game.
