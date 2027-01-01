// Loads Umami usage stats only if the site owner has turned them on, and neither
// this person nor their browser has turned them off. When they are off, nothing
// is requested from Umami. The owner's choice is window.NIGHTSHIFT_ANALYTICS,
// set by the static edition's config.js or added by server.js.
(() => {
  const KEY = "nightshift-analytics";
  const SCRIPT = "https://umami.palmtree.technology/script.js";
  const WEBSITE_ID = "7505e3a6-2dac-4e12-b4b8-9b9c7d1c5eb4";
  let loaded = false;

  // "on", "off" (this person's choice), or why else it is off: "owner" (not
  // turned on for this site), "browser" (a privacy signal) or "storage" (a choice could not be saved).
  function state() {
    if (window.NIGHTSHIFT_ANALYTICS !== true) return "owner";
    const { doNotTrack, globalPrivacyControl } = window.navigator;
    if (globalPrivacyControl === true || doNotTrack === "1") return "browser";
    try {
      return window.localStorage.getItem(KEY) === "off" ? "off" : "on";
    } catch {
      return "storage";
    }
  }

  function load() {
    if (loaded || state() !== "on") return;
    loaded = true;
    const script = window.document.createElement("script");
    script.async = true;
    script.src = SCRIPT;
    script.dataset.websiteId = WEBSITE_ID;
    window.document.head.append(script);
  }

  // Returns true if the page must reload to stop a script that already ran.
  function set(enabled) {
    try { window.localStorage.setItem(KEY, enabled ? "on" : "off"); } catch {}
    load();
    return loaded && state() !== "on";
  }

  window.NightShiftAnalytics = { state, set };
  load();
})();
