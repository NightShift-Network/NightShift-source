// Decides which Wisp server this page uses. The static edition's build adds
// /config.js, which sets window.NIGHTSHIFT_STATIC; without it NightShift always
// uses the server it was loaded from.
(() => {
  const KEY = "nightshift-wisp-url";
  const edition = window.NIGHTSHIFT_STATIC;
  const isStatic = Boolean(edition);
  let unsaved = ""; // used when this browser blocks storage

  function normalize(input) {
    const text = String(input || "").trim();
    let url;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `wss://${text}`); } catch {}
    const secure = url && ["wss:", "https:"].includes(url.protocol);
    const local = url && ["ws:", "http:"].includes(url.protocol) && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (!text || !url || url.username || url.password || !(secure || local)) {
      throw new Error("Enter a full Wisp address that starts with wss://");
    }
    return `${secure ? "wss" : "ws"}://${url.host}${url.pathname.replace(/\/*$/, "/")}`;
  }

  const valid = value => {
    try { return normalize(value); } catch { return ""; }
  };
  const preset = isStatic ? valid(edition.wisp) : "";

  function saved() {
    if (unsaved) return unsaved;
    try { return valid(window.localStorage.getItem(KEY)); } catch { return ""; }
  }

  function current() {
    if (isStatic) return saved() || preset;
    return `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/wisp/`;
  }

  function save(value) {
    const url = normalize(value);
    unsaved = "";
    try { window.localStorage.setItem(KEY, url); } catch { unsaved = url; }
  }

  function reset() {
    unsaved = "";
    try { window.localStorage.removeItem(KEY); } catch {}
  }

  // A Wisp server speaks first, with a CONTINUE packet (type 3) on stream 0.
  function test(url, timeoutMs = 10_000) {
    return new Promise((resolve, reject) => {
      const socket = new window.WebSocket(url);
      const finish = message => {
        clearTimeout(timer);
        socket.onmessage = socket.onclose = socket.onerror = null;
        socket.close();
        if (message) reject(new Error(message)); else resolve();
      };
      const timer = setTimeout(() => finish("The server did not answer. Check that it is running."), timeoutMs);
      const unreachable = () => finish("Could not reach that server. Check the address and that it is running.");
      socket.binaryType = "arraybuffer";
      socket.onclose = unreachable;
      socket.onerror = unreachable;
      socket.onmessage = ({ data }) => {
        const packet = data instanceof ArrayBuffer && data.byteLength >= 5 ? new DataView(data) : null;
        const isWisp = packet && packet.getUint8(0) === 3 && packet.getUint32(1, true) === 0;
        finish(isWisp ? "" : "That address answered, but it is not a Wisp server.");
      };
    });
  }

  function redacted(url) {
    try {
      const { protocol, host } = new URL(url);
      return `${protocol}//${host}/…`;
    } catch {
      return "not set";
    }
  }

  // Connect links carry the address after "#". Take it out of the address bar
  // before anything else on the page can record it.
  let pending = "";
  if (isStatic && window.location.hash.startsWith("#wisp=")) {
    try { pending = valid(decodeURIComponent(window.location.hash.slice(6))); } catch {}
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }

  if (isStatic && window.document) {
    // A link opened in a tab that is already here changes only the hash.
    window.addEventListener("hashchange", () => {
      if (window.location.hash.startsWith("#wisp=")) window.location.reload();
    });
    window.document.addEventListener("DOMContentLoaded", () => {
      window.document.querySelectorAll("[data-static-only]").forEach(element => { element.hidden = false; });
    });
  }

  // A static host cannot scan for plugins, so the build lists them in a file.
  const pluginsUrl = isStatic ? "/plugins/index.json" : "/api/plugins";

  window.NightShiftWisp = { isStatic, pluginsUrl, preset, pending, normalize, saved, current, save, reset, test, redacted };
})();
