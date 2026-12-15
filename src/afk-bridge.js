/*
 * AFK Manager bridge for a same-origin Eaglercraft client.
 * Runs only after the user presses Start in the manager.
 * Does not bypass authentication, anti-cheat, bans or server policies.
 */
(() => {
  if (window.__AFK_MANAGER_BRIDGE__) return;
  window.__AFK_MANAGER_BRIDGE__ = true;

  let timer = null;
  const held = new Map();
  const managerOrigin = window.location.origin;

  function send(data) {
    if (window.parent && window.parent !== window) window.parent.postMessage(data, managerOrigin);
  }

  function dispatch(type, key, code, keyCode) {
    const target = window;
    const event = new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, composed: true });
    try {
      Object.defineProperty(event, "keyCode", { get: () => keyCode });
      Object.defineProperty(event, "which", { get: () => keyCode });
    } catch {}
    target.dispatchEvent(event);
  }

  function press(key, code, keyCode, duration = 180) {
    if (held.has(code)) return;
    dispatch("keydown", key, code, keyCode);
    const timeout = window.setTimeout(() => {
      dispatch("keyup", key, code, keyCode);
      held.delete(code);
    }, duration);
    held.set(code, timeout);
  }

  function releaseAll() {
    const known = { KeyW: ["w", 87], KeyS: ["s", 83] };
    for (const [code, timeout] of held) {
      window.clearTimeout(timeout);
      const pair = known[code];
      if (pair) dispatch("keyup", pair[0], code, pair[1]);
    }
    held.clear();
  }

  function pulse() {
    press("w", "KeyW", 87, 180);
    window.setTimeout(() => press("s", "KeyS", 83, 180), 320);
  }

  function stop() {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    releaseAll();
    send({ type: "AFK_MANAGER_STATE", running: false });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== managerOrigin) return;
    if (event.data?.type === "AFK_MANAGER_START") {
      stop();
      const interval = Math.max(15000, Math.min(Number(event.data.intervalMs) || 30000, 120000));
      pulse();
      timer = window.setInterval(pulse, interval);
      send({ type: "AFK_MANAGER_STATE", running: true });
    } else if (event.data?.type === "AFK_MANAGER_STOP") {
      stop();
    }
  });

  window.addEventListener("afk-manager:chat", (event) => {
    const message = String(event.detail ?? "").slice(0, 500);
    if (message) send({ type: "AFK_GAME_CHAT", message });
  });

  window.addEventListener("pagehide", stop);
  send({ type: "AFK_MANAGER_READY" });
})();
