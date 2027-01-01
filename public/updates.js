// Tells people when a static copy of NightShift is out of date. Asks GitHub for
// the newest version number at most once a day. Does nothing in the normal
// version, where setup.sh tells the owner instead, or on the hosted site, which
// is always the newest.
(() => {
  const VERSION = "__NIGHTSHIFT_VERSION__"; // filled in by scripts/build-static.mjs
  // Not the hosted site, so networks don't see NightShift's name in the request.
  const SOURCE = "https://raw.githubusercontent.com/NightShift-Network/NightShift-static/main/version.json";
  const HOSTED = "nightshift-network.github.io";
  const KEY = "nightshift-update";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const TIMEOUT_MS = 10_000;

  const valid = version => typeof version === "string" && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version);
  function older(a, b) {
    if (!valid(a) || !valid(b)) return false;
    const [left, right] = [a, b].map(version => version.split(".").map(Number));
    const at = left.findIndex((part, index) => part !== right[index]);
    return at >= 0 && left[at] < right[at];
  }

  const enabled = window.NightShiftWisp.isStatic && valid(VERSION) && window.location.hostname !== HOSTED;

  function read() {
    try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }

  // Returns false if it could not be saved.
  function save(changes) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ ...read(), ...changes }));
      return true;
    } catch { return false; }
  }

  async function check() {
    if (!enabled) return;
    const age = Date.now() - read().checkedAt;
    if (age >= 0 && age < DAY_MS) return;
    // Saved first, so a failed check waits a day too. If it cannot be saved,
    // once a day cannot be kept, so don't ask at all.
    if (!save({ checkedAt: Date.now() })) return;
    try {
      const response = await window.fetch(SOURCE, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) return;
      const { version, importantVersion } = await response.json();
      if (valid(version) && valid(importantVersion)) save({ version, importantVersion });
    } catch {}
  }

  // state is "off" (never checks here), "unknown", "current" or "outdated".
  // important is true when this copy should say so to everyone.
  function status() {
    if (!enabled) return { state: "off", version: valid(VERSION) ? VERSION : "", latest: "", important: false };
    const { version: latest, importantVersion, dismissed } = read();
    const state = !valid(latest) ? "unknown" : older(VERSION, latest) ? "outdated" : "current";
    const important = state === "outdated" && older(VERSION, importantVersion) && dismissed !== importantVersion;
    return { state, version: VERSION, latest: valid(latest) ? latest : "", important };
  }

  const dismiss = () => save({ dismissed: read().importantVersion });

  window.NightShiftUpdates = { enabled, ready: check(), status, dismiss };
})();
