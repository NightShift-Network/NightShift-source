(() => {
  const tabsEl = document.querySelector("#tabs");
  const browserTabButton = document.querySelector("#browser-tab");
  const framesEl = document.querySelector("#frames");
  const homeView = document.querySelector("#home-view");
  const heroTagline = homeView.querySelector(".hero-tagline");
  const defaultTagline = heroTagline.textContent;
  let homeShown = false;
  const lateLine = () => {
    const line = easterEggs?.lateLine();
    if (line) easterEggs.discover("late"); // quietly, since nobody asked for it
    return line;
  };
  const pageLoading = document.querySelector("#page-loading");
  const pageLoadingNote = document.querySelector("#page-loading-note");
  const alternateTransportButton = document.querySelector("#retry-other-transport");
  const backButton = document.querySelector("#back");
  const forwardButton = document.querySelector("#forward");
  const address = document.querySelector("#address");
  const heroAddress = document.querySelector("#hero-address");
  const toast = document.querySelector("#toast");
  const bookmarkButton = document.querySelector("#bookmark");
  const quickSwitcher = document.querySelector("#quick-switcher");
  const quickSwitcherInput = document.querySelector("#quick-switcher-input");
  const quickSwitcherResults = document.querySelector("#quick-switcher-results");
  let quickSwitcherItems = [];
  let quickSwitcherMatches = [];
  let quickSwitcherIndex = 0;
  let quickSwitcherPreviousFocus = null;
  const browserShell = document.querySelector(".browser");
  const fullscreenButton = document.querySelector("#enter-fullscreen");
  const fullscreenExitButton = document.querySelector("#exit-fullscreen");
  let fullscreenMode = false;
  let nativeFullscreenMode = false;
  const bookmarksBar = document.querySelector("#bookmarks-bar");
  const bookmarkItems = document.querySelector("#bookmark-items");
  const settingsDialog = document.querySelector("#settings");
  const INTERNAL_NEW_TAB = "nightshift://newtab";
  const INTERNAL_SETTINGS = "nightshift://settings";
  // Hidden on purpose: typing it works, but no list or suggestion mentions it.
  const SECRET_TITLES = { "nightshift://moon": "Moon", "nightshift://secrets": "Secrets" };
  const easterEggs = window.NightShiftEasterEggs;
  const internalPage = document.querySelector("#internal-page");
  const UPDATE_HELP_URL = "https://github.com/NightShift-Network/NightShift-static#updating";
  const INTERNAL_PAGES = ["history", "downloads", "bookmarks", "about", "privacy", "diagnostics", "shortcuts", "plugins", "help"];
  const INTERNAL_URLS = [INTERNAL_NEW_TAB, INTERNAL_SETTINGS, ...INTERNAL_PAGES.map(page => `nightshift://${page}`)];
  const INTERNAL_TITLES = {
    [INTERNAL_NEW_TAB]: "New tab",
    [INTERNAL_SETTINGS]: "Settings",
    ...SECRET_TITLES,
    ...Object.fromEntries(INTERNAL_PAGES.map(page => [`nightshift://${page}`, page[0].toUpperCase() + page.slice(1)])),
  };
  const internalTitleFor = url => INTERNAL_TITLES[url] || "New tab";
  const HISTORY_KEY = "nightshift-browsing-history";
  const MAX_HISTORY_ENTRIES = 500;
  const DOWNLOADS_KEY = "nightshift-downloads";
  const MAX_DOWNLOAD_ENTRIES = 200;
  const SESSION_ONLY_KEY = "nightshift-session-only";
  const PRIVACY_KEY = "nightshift-privacy-settings";
  const PLUGIN_PREFERENCES_KEY = "nightshift-plugin-preferences";
  const PLUGIN_SETTINGS_KEY = "nightshift-plugin-settings";
  const pluginSettingsRenderers = new Map();
  const pluginSettingsPanels = new Map();

  function loadPluginSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(PLUGIN_SETTINGS_KEY) || "{}");
      return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    } catch { return {}; }
  }

  function getPluginSettings(pluginId) {
    const settings = loadPluginSettings()[pluginId];
    return settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {};
  }

  function savePluginSettings(pluginId, settings) {
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(pluginId) || !settings || typeof settings !== "object" || Array.isArray(settings)) return false;
    try {
      const allSettings = loadPluginSettings();
      allSettings[pluginId] = JSON.parse(JSON.stringify(settings));
      localStorage.setItem(PLUGIN_SETTINGS_KEY, JSON.stringify(allSettings));
      return true;
    } catch { return false; }
  }

  window.NightShiftPlugins = Object.freeze({
    registerSettings(pluginId, renderer) {
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(pluginId) || typeof renderer !== "function") return false;
      pluginSettingsRenderers.set(pluginId, renderer);
      document.dispatchEvent(new CustomEvent("nightshift-plugin-settings-registered", { detail: { pluginId } }));
      return true;
    },
    getSettings: getPluginSettings,
    saveSettings: savePluginSettings,
  });
  document.addEventListener("nightshift-plugin-settings-registered", event => {
    pluginSettingsPanels.get(event.detail?.pluginId)?.();
  });
  const searchEngineSelect = document.querySelector("#search-engine");
  const browserTransportSelect = document.querySelector("#browser-transport");
  const syncXhrCheckbox = document.querySelector("#sync-xhr");
  const customSearchRow = document.querySelector("#custom-search-row");
  const customSearchInput = document.querySelector("#custom-search");
  const shortcutList = document.querySelector("#shortcuts");
  const shortcutEditor = document.querySelector("#shortcut-editor");
  const cloakModeSelect = document.querySelector("#cloak-mode");
  const favoriteCloakModeSelect = document.querySelector("#favorite-cloak-mode");
  const autoCloakCheckbox = document.querySelector("#auto-cloak");
  const appleTouchDisguiseCheckbox = document.querySelector("#apple-touch-disguise");
  const cloakTitleInput = document.querySelector("#cloak-title");
  const cloakIconInput = document.querySelector("#cloak-icon");
  const cloakRedirectInput = document.querySelector("#cloak-redirect");
  const cloakTabButton = document.querySelector("#cloak-tab");
  const sessionOnlyCheckbox = document.querySelector("#session-only");
  const analyticsCheckbox = document.querySelector("#analytics");
  const panicKeyInput = document.querySelector("#panic-key");
  const panicUrlInput = document.querySelector("#panic-url");
  let panicKeyDraft = "";
  const DEFAULT_SHORTCUTS = [
    { name: "Wikipedia", url: "https://www.wikipedia.org", description: "Knowledge, freely shared" },
    { name: "Reddit", url: "https://www.reddit.com", description: "Find your community" },
    { name: "YouTube", url: "https://www.youtube.com", description: "Something worth watching" },
    { name: "Duck.ai", url: "https://duck.ai/", description: "Private AI chat" },
  ];
  const SEARCH_ENGINES = {
    duckduckgo: "https://duckduckgo.com/?q=%s",
    brave: "https://search.brave.com/search?q=%s",
    startpage: "https://www.startpage.com/sp/search?query=%s",
    palmtree: "https://search.palmtree.technology/?q=%s",
  };
  // Chat/AI apps stream replies over WebSockets, the most transport-sensitive
  // feature a site can use. These hosts get a tailored loading hint.
  const AI_HOSTS = new Set([
    "chatgpt.com",
    "chat.openai.com",
    "claude.ai",
    "gemini.google.com",
    "bard.google.com",
    "perplexity.ai",
    "copilot.microsoft.com",
    "poe.com",
    "you.com",
    "character.ai",
    "c.ai",
    "mistral.ai",
    "deepseek.com",
    "groq.com",
  ]);
  let searchSettings = loadSearchSettings();
  let browserTransport = loadBrowserTransport();
  let syncXhr = loadSyncXhr();
  let activeTransport = browserTransport;
  let siteTransports = loadSiteTransports();
  let shortcuts = loadShortcuts();
  let cloakMode = loadCloakMode();
  let favoriteCloakMode = loadFavoriteCloakMode();
  let cloakSettings = loadCloakSettings();
  let appleTouchDisguise = loadAppleTouchDisguise();
  let sessionOnly = loadSessionOnly();
  let privacySettings = loadPrivacySettings();
  let bookmarks = loadBookmarks();
  let browsingHistory = loadBrowsingHistory();
  let downloads = loadDownloads();
  let historySearch = "";
  let tabs = [];
  let activeId = null;
  let nextId = 1;
  let toastTimer;
  let controllerPromise;

  const DEFAULT_APPLE_TOUCH_ICON = "/images/nightshift.png";
  const NOTES_APPLE_TOUCH_ICON = "/images/apple-notes.png";

  function updateAppleTouchIcon(disguise) {
    let link = document.querySelector("#apple-touch-icon");
    if (!link) {
      link = document.createElement("link");
      link.id = "apple-touch-icon";
      link.rel = "apple-touch-icon";
      document.head.append(link);
    }
    link.href = disguise ? NOTES_APPLE_TOUCH_ICON : DEFAULT_APPLE_TOUCH_ICON;
  }
  updateAppleTouchIcon(appleTouchDisguise);

  const icon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>`;
  const activeTab = () => tabs.find(tab => tab.id === activeId);
  const isInternalUrl = value => Object.hasOwn(SECRET_TITLES, value) || INTERNAL_URLS.includes(value);
  const faviconText = (tab) => !tab.url || isInternalUrl(tab.url) ? icon : (new URL(tab.url).hostname.replace(/^www\./, "")[0] || "•").toUpperCase();

  function loadSearchSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("nightshift-search-settings") || "null");
      if (saved && ["duckduckgo", "brave", "startpage", "palmtree", "custom"].includes(saved.engine)) {
        return { engine: saved.engine, endpoint: typeof saved.endpoint === "string" ? saved.endpoint : "" };
      }
    } catch {}
    return { engine: "duckduckgo", endpoint: "" };
  }

  function loadPluginPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(PLUGIN_PREFERENCES_KEY) || "{}");
      return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    } catch { return {}; }
  }

  function savePluginPreferences(preferences) {
    try { localStorage.setItem(PLUGIN_PREFERENCES_KEY, JSON.stringify(preferences)); } catch {}
  }

  async function loadEnabledPlugins() {
    try {
      const response = await fetch(window.NightShiftWisp.pluginsUrl, { cache: "no-store" });
      if (!response.ok) return;
      const plugins = await response.json();
      if (!Array.isArray(plugins)) return;
      const preferences = loadPluginPreferences();
      plugins.filter(plugin => preferences[plugin.id] !== false).forEach(plugin => {
        (plugin.styles || []).forEach(href => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = href;
          link.dataset.nightshiftPlugin = plugin.id;
          document.head.append(link);
        });
        if (plugin.script) {
          const script = document.createElement("script");
          script.src = plugin.script;
          script.defer = true;
          script.dataset.nightshiftPlugin = plugin.id;
          document.head.append(script);
        }
      });
    } catch (error) {
      recordDiagnostic(`Plugin loading failed: ${error.message || error}`);
    }
  }

  const TRANSPORT_KEY = "nightshift-browser-transport";
  const LEGACY_TRANSPORT_KEYS = ["nightshift-pr" + "0xy-transport", "nightshift-pro" + "xy-transport"];

  const SYNC_XHR_KEY = "nightshift-sync-xhr";

  function loadSyncXhr() {
    try {
      return localStorage.getItem(SYNC_XHR_KEY) === "true";
    } catch {}
    return false;
  }

  // Keep a small buffer of page errors so the diagnostics dump has something
  // useful to share when a site will not load.
  const diagnosticErrors = [];

  function recordDiagnostic(message) {
    diagnosticErrors.push({ at: new Date().toISOString(), message: String(message) });
    if (diagnosticErrors.length > 8) diagnosticErrors.shift();
  }

  window.addEventListener("error", event => recordDiagnostic(event.message || "Unknown page error"));
  window.addEventListener("unhandledrejection", event => recordDiagnostic(event.reason || "Unhandled promise rejection"));

  function buildDiagnostics() {
    const lines = [
      "NightShift diagnostics",
      `Generated: ${new Date().toISOString()}`,
      `URL: ${location.href}`,
      `User agent: ${navigator.userAgent}`,
      `Transport: ${activeTransport} (default ${browserTransport})`,
      `Remembered site transports: ${Object.keys(siteTransports).length}`,
      `Sync XHR support: ${syncXhr ? "on" : "off"}`,
      `Service worker: ${"serviceWorker" in navigator ? (navigator.serviceWorker.controller ? "controlling" : "registered") : "unavailable"}`,
      `Scramjet: ${typeof window.$scramjet === "undefined" ? "not loaded" : "loaded"}`,
      `Controller: ${typeof window.$scramjetController === "undefined" ? "not loaded" : "loaded"}`,
      `Edition: ${window.NightShiftWisp.isStatic ? "static" : "server"}`,
      `Wisp endpoint: ${window.NightShiftWisp.isStatic ? window.NightShiftWisp.redacted(window.NightShiftWisp.current()) : window.NightShiftWisp.current()}`,
      `Screen: ${window.screen?.width || "?"}x${window.screen?.height || "?"}`,
    ];
    if (diagnosticErrors.length > 0) {
      lines.push("Recent errors:");
      diagnosticErrors.forEach(({ at, message }) => lines.push(`  ${at} ${message}`));
    } else {
      lines.push("Recent errors: none recorded");
    }
    return lines.join("\n");
  }

  async function copyDiagnostics() {
    const text = buildDiagnostics();
    try {
      await navigator.clipboard.writeText(text);
      notify("Diagnostics copied.");
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      document.body.append(textarea);
      textarea.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch {}
      textarea.remove();
      notify(copied ? "Diagnostics copied." : "Could not copy diagnostics.");
    }
  }

  const SITE_TRANSPORT_KEY = "nightshift-site-transports";

  function loadSiteTransports() {
    try {
      const saved = JSON.parse(localStorage.getItem(SITE_TRANSPORT_KEY) || "{}");
      if (saved && typeof saved === "object") {
        const cleaned = {};
        for (const [host, kind] of Object.entries(saved)) {
          if (host && (kind === "epoxy" || kind === "libcurl")) cleaned[host] = kind;
        }
        return cleaned;
      }
    } catch {}
    return {};
  }

  function saveSiteTransports() {
    try {
      if (Object.keys(siteTransports).length === 0) localStorage.removeItem(SITE_TRANSPORT_KEY);
      else localStorage.setItem(SITE_TRANSPORT_KEY, JSON.stringify(siteTransports));
    } catch {}
  }

  function hostnameOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
  }

  // Decode the real destination of a proxied frame. Scramjet serves frames at
  // "/~/sj/<controller-id>/<frame-id>/<encoded-url>" (same-origin), so the
  // destination is readable and decodable from the frame's location. There are
  // two id segments to skip before the encoded URL.
  function decodeFrameUrl(frame) {
    try {
      const href = frame.contentWindow?.location?.href || "";
      const marker = "/sj/";
      const start = href.indexOf(marker);
      if (start === -1) return "";
      const afterMarker = href.slice(start + marker.length);
      const firstSlash = afterMarker.indexOf("/");
      if (firstSlash === -1) return "";
      const secondSlash = afterMarker.indexOf("/", firstSlash + 1);
      if (secondSlash === -1) return "";
      // The destination is percent-encoded, so a literal "?" or "#" is
      // Scramjet's own: "?" starts its internal parameters ($io, $rfp, …),
      // which must not leak into the recorded URL, and "#" the real fragment.
      const [beforeHash, hash = ""] = afterMarker.slice(secondSlash + 1).split("#");
      const codec = window.$scramjetController?.config?.codec;
      const decoded = codec?.decode(beforeHash.split("?")[0]);
      if (!decoded || !/^(https?:|about:)/i.test(decoded)) return "";
      return hash ? `${decoded}#${codec.decode(hash)}` : decoded;
    } catch {
      return "";
    }
  }

  // Record a page the frame reached on its own (link click, redirect, or SPA
  // pushState), so Back/Forward can walk in-frame navigation too.
  function recordFrameDestination(tab, dest) {
    tab.frameUrl = dest;
    if (tab.loading || dest === tab.url) return; // app-initiated navigation completing
    tab.history = tab.history.slice(0, tab.historyIndex + 1);
    tab.historyEntryIds = (tab.historyEntryIds || []).slice(0, tab.historyIndex + 1);
    tab.history.push(dest);
    let title = "";
    try { title = tab.frame.contentDocument?.title?.trim() || ""; } catch {}
    tab.historyEntryIds.push(recordHistoryVisit(dest, title));
    tab.historyIndex = tab.history.length - 1;
    tab.url = dest;
    tab.title = title || "Loading…";
  }

  // Poll the active frame's location: full navigations fire the iframe "load"
  // event, but SPA history.pushState changes do not, and those are common.
  function startFrameWatcher(tab) {
    // Only the active tab needs a running watcher; stop any others so their
    // intervals do not keep firing for the lifetime of a background tab.
    tabs.forEach(other => { if (other !== tab) clearInterval(other.locationTimer); });
    clearInterval(tab.locationTimer);
    tab.locationTimer = setInterval(() => {
      if (tab.id !== activeId || !tab.url || isInternalUrl(tab.url)) return;
      const dest = decodeFrameUrl(tab.frame);
      if (!dest) return;
      if (dest === tab.frameUrl) {
        // The URL has not changed, but an SPA may have set its document title
        // after we recorded the navigation while the title was still empty.
        if (tab.title === "Loading…") {
          let lateTitle = "";
          try { lateTitle = tab.frame.contentDocument?.title?.trim() || ""; } catch {}
          if (lateTitle) {
            tab.title = lateTitle;
            updateHistoryVisitTitle(tab.historyEntryIds?.[tab.historyIndex], lateTitle);
            render();
          }
        }
        return;
      }
      const wasLoading = tab.loading;
      recordFrameDestination(tab, dest);
      if (!wasLoading) {
        let spaTitle = "";
        try { spaTitle = tab.frame.contentDocument?.title?.trim() || ""; } catch {}
        if (spaTitle) {
          tab.title = spaTitle;
          updateHistoryVisitTitle(tab.historyEntryIds?.[tab.historyIndex], spaTitle);
        }
        render();
      }
    }, 800);
  }

  // Remember the transport that loaded a site so revisits start with it.
  // The default transport is implied, so only the non-default is stored.
  function rememberSiteTransport(url, kind) {
    const host = hostnameOf(url);
    if (!host || !["epoxy", "libcurl"].includes(kind) || kind === browserTransport) return;
    siteTransports = { ...siteTransports, [host]: kind };
    saveSiteTransports();
  }

  function preferredTransportFor(url) {
    return siteTransports[hostnameOf(url)] || browserTransport;
  }

  async function useTransport(kind) {
    const controller = await getBrowserController();
    controller.setTransport(await makeTransport(kind));
    activeTransport = kind;
  }

  function loadBrowserTransport() {
    try {
      const saved = localStorage.getItem(TRANSPORT_KEY) || LEGACY_TRANSPORT_KEYS.map(key => localStorage.getItem(key)).find(Boolean);
      if (saved === "epoxy" || saved === "libcurl") {
        try {
          localStorage.setItem(TRANSPORT_KEY, saved);
          LEGACY_TRANSPORT_KEYS.forEach(key => localStorage.removeItem(key));
        } catch {}
        return saved;
      }
    } catch {}
    return "libcurl";
  }

  function loadShortcuts() {
    try {
      const saved = JSON.parse(localStorage.getItem("nightshift-shortcuts") || "null");
      if (Array.isArray(saved)) {
        const previousDefaults = [
          ["https://www.wikipedia.org", "https://www.reddit.com", "https://www.youtube.com", "https://news.ycombinator.com"],
          ["https://www.wikipedia.org", "https://www.youtube.com", "https://duck.ai/"],
        ].map(urls => urls.sort());
        const savedUrls = saved.map(item => item?.url).sort();
        if (previousDefaults.some(urls => saved.length === urls.length && savedUrls.every((url, index) => url === urls[index]))) {
          const migrated = DEFAULT_SHORTCUTS.map(item => ({ ...item }));
          try { localStorage.setItem("nightshift-shortcuts", JSON.stringify(migrated)); } catch {}
          return migrated;
        }
        return saved.filter(item => item && typeof item.name === "string" && typeof item.url === "string").slice(0, 12);
      }
    } catch {}
    return DEFAULT_SHORTCUTS.map(item => ({ ...item }));
  }

  function loadCloakMode() {
    try {
      const saved = localStorage.getItem("nightshift-cloak-mode");
      if (["none", "about:blank", "blob"].includes(saved)) return saved;
    } catch {}
    return "none";
  }

  function loadFavoriteCloakMode() {
    try {
      const saved = localStorage.getItem("nightshift-favorite-cloak-mode");
      if (["about:blank", "blob"].includes(saved)) return saved;
    } catch {}
    return "blob";
  }

  function loadCloakSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("nightshift-cloak-settings") || "null");
      if (saved && typeof saved === "object") {
        return {
          title: typeof saved.title === "string" ? saved.title.slice(0, 64) : "Nightshift",
          icon: typeof saved.icon === "string" ? saved.icon : "",
          redirect: normalizeCloakRedirect(saved.redirect) || "https://www.google.com/",
          autoCloak: typeof saved.autoCloak === "boolean" ? saved.autoCloak : true,
        };
      }
    } catch {}
    return { title: "Nightshift", icon: "", redirect: "https://www.google.com/", autoCloak: true };
  }

  function loadAppleTouchDisguise() {
    try {
      return localStorage.getItem("nightshift-apple-touch-disguise") === "true";
    } catch {}
    return false;
  }

  function normalizeCloakRedirect(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
      const input = value.trim();
      if (/^[a-z][a-z\d+.-]*:/i.test(input) && !/^https?:\/\//i.test(input)) return null;
      const parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch {}
    return null;
  }

  function getCloakIconUrl(value) {
    const icon = value.trim();
    if (!icon) return document.querySelector('link[rel~="icon"]')?.href || "";
    if (/^data:image\//i.test(icon)) return icon;
    try {
      const parsed = new URL(icon, location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch {}
    return null;
  }

  function loadBookmarks() {
    try {
      const saved = JSON.parse(localStorage.getItem("nightshift-bookmarks") || "[]");
      if (Array.isArray(saved)) return saved.filter(item => item && typeof item.url === "string" && typeof item.title === "string");
    } catch {}
    return [];
  }

  function saveBookmarks() {
    try { localStorage.setItem("nightshift-bookmarks", JSON.stringify(bookmarks)); } catch {}
  }

  function loadBrowsingHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved.filter(entry => {
        if (!entry || typeof entry.url !== "string" || typeof entry.title !== "string" || typeof entry.visitedAt !== "string") return false;
        try { return ["http:", "https:"].includes(new URL(entry.url).protocol); } catch { return false; }
      }).slice(0, MAX_HISTORY_ENTRIES);
    } catch { return []; }
  }

  function saveBrowsingHistory() {
    if (sessionOnly) return;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(browsingHistory)); } catch {}
  }

  function recordHistoryVisit(url, title = "") {
    if (isInternalUrl(url)) return null;
    let parsed;
    try { parsed = new URL(url); } catch { return null; }
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    browsingHistory.unshift({ id, url: parsed.href, title: title.trim() || parsed.hostname.replace(/^www\./, ""), visitedAt: new Date().toISOString() });
    browsingHistory = browsingHistory.slice(0, MAX_HISTORY_ENTRIES);
    saveBrowsingHistory();
    return id;
  }

  function updateHistoryVisitTitle(id, title) {
    if (!id || !title) return;
    const entry = browsingHistory.find(item => item.id === id);
    if (!entry || !title.trim()) return;
    entry.title = title.trim().slice(0, 300);
    saveBrowsingHistory();
  }

  function clearBrowsingHistory() {
    browsingHistory = [];
    try { localStorage.removeItem(HISTORY_KEY); } catch {}
    tabs.forEach(tab => {
      tab.history = tab.url ? [tab.url] : [];
      tab.historyEntryIds = tab.url ? [null] : [];
      tab.historyIndex = tab.history.length - 1;
    });
  }

  // Downloads saved through NightShift are tracked like history: capped,
  // searchable from nightshift://downloads, and suppressed under session-only.
  function loadDownloads() {
    if (sessionOnly) return [];
    try {
      const saved = JSON.parse(localStorage.getItem(DOWNLOADS_KEY) || "[]");
      if (!Array.isArray(saved)) return [];
      return saved
        .filter(entry => entry && typeof entry.filename === "string" && typeof entry.downloadedAt === "string")
        .slice(0, MAX_DOWNLOAD_ENTRIES);
    } catch { return []; }
  }

  function saveDownloads() {
    if (sessionOnly) return;
    try { localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(downloads)); } catch {}
  }

  function recordDownload(filename, url = "", size = null) {
    const name = typeof filename === "string" && filename.trim() ? filename.trim().slice(0, 300) : "download";
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    downloads.unshift({
      id,
      filename: name,
      url: typeof url === "string" ? url.slice(0, 2048) : "",
      size: Number.isFinite(size) && size > 0 ? size : null,
      downloadedAt: new Date().toISOString(),
    });
    downloads = downloads.slice(0, MAX_DOWNLOAD_ENTRIES);
    saveDownloads();
    if (internalPage.dataset.renderedPage === "downloads") renderInternalPage("downloads");
  }

  function clearDownloads() {
    downloads = [];
    try { localStorage.removeItem(DOWNLOADS_KEY); } catch {}
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
    return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
  }

  // Privacy & safety: session-only history, a panic key that leaves NightShift
  // instantly, and a one-shot clear of browsing traces.
  function loadSessionOnly() {
    try { return localStorage.getItem(SESSION_ONLY_KEY) === "true"; } catch {}
    return false;
  }

  function loadPrivacySettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRIVACY_KEY) || "null");
      if (saved && typeof saved === "object") {
        return {
          panicKey: typeof saved.panicKey === "string" ? saved.panicKey.slice(0, 20) : "",
          panicUrl: normalizeCloakRedirect(saved.panicUrl) || "https://www.google.com/",
        };
      }
    } catch {}
    return { panicKey: "", panicUrl: "https://www.google.com/" };
  }

  function savePrivacySettings() {
    try { localStorage.setItem(PRIVACY_KEY, JSON.stringify(privacySettings)); } catch {}
  }

  function describeKey(key) {
    if (!key) return "";
    if (key === " ") return "Space";
    return key.length === 1 ? key.toUpperCase() : key;
  }

  function triggerPanic() {
    const url = normalizeCloakRedirect(privacySettings.panicUrl) || "https://www.google.com/";
    try { sessionStorage.clear(); } catch {}
    location.replace(url);
  }

  function quickClear() {
    clearBrowsingHistory();
    clearDownloads();
    diagnosticErrors.length = 0;
    historySearch = "";
    try { sessionStorage.setItem("nightshift-autocloak-attempted", "1"); } catch {}
    closeFind();
    tabs.slice().forEach(tab => {
      clearInterval(tab.locationTimer);
      clearTimeout(tab.loadingTimer);
      tab.frame.remove();
    });
    tabs = [];
    activeId = null;
    createTab(INTERNAL_NEW_TAB);
    notify("Browsing data cleared.");
  }

  function updateBookmarkForTab(tab) {
    const saved = bookmarks.find(item => item.url === tab.url);
    if (!saved) return;
    if (tab.title && tab.title !== "Loading…") saved.title = tab.title;
    saveBookmarks();
  }

  function notify(message, duration = 2300) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), duration);
  }

  function render() {
    tabsEl.replaceChildren();
    browserTabButton.setAttribute("aria-pressed", "true");
    tabs.forEach(tab => {
      const button = document.createElement("button");
      button.className = `tab${tab.id === activeId ? " active" : ""}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab.id === activeId));
      button.title = tab.url || INTERNAL_NEW_TAB;
      const mark = document.createElement("span");
      mark.className = "tab-favicon";
      if (tab.url && !isInternalUrl(tab.url)) mark.textContent = faviconText(tab); else mark.innerHTML = icon;
      const label = document.createElement("span");
      label.className = "tab-title";
      label.textContent = tab.title || "New tab";
      const close = document.createElement("span");
      close.className = "tab-close";
      close.setAttribute("role", "button");
      close.setAttribute("aria-label", `Close ${label.textContent}`);
      close.textContent = "×";
      close.addEventListener("click", event => { event.stopPropagation(); closeTab(tab.id); });
      button.append(mark, label, close);
      button.addEventListener("click", () => activate(tab.id));
      tabsEl.append(button);
    });
    tabs.forEach(tab => {
      tab.frame.classList.toggle("active", tab.id === activeId && Boolean(tab.url) && !isInternalUrl(tab.url));
    });
    const current = activeTab();
    const canFullscreen = Boolean(current?.url && !isInternalUrl(current.url));
    fullscreenButton.disabled = !canFullscreen;
    fullscreenButton.setAttribute("aria-pressed", String(fullscreenMode));
    fullscreenButton.title = fullscreenMode ? "Exit fullscreen" : "Enter fullscreen";
    fullscreenButton.setAttribute("aria-label", fullscreenButton.title);
    fullscreenExitButton.hidden = !fullscreenMode;
    const internalSettings = current?.url === INTERNAL_SETTINGS;
    const internalNewTab = !current?.url || current.url === INTERNAL_NEW_TAB;
    const internalRoute = Boolean(current?.url && isInternalUrl(current.url));
    const settingsWasOpen = !settingsDialog.hidden;
    settingsDialog.hidden = !internalSettings;
    // Populate only when the dialog first opens. render() also runs for
    // unrelated updates (e.g. a background tab finishing its load), and
    // re-populating then would discard edits the user is making in the form.
    if (internalSettings && !settingsWasOpen) populateSettings();
    internalPage.hidden = !internalRoute || internalNewTab || internalSettings;
    internalPage.classList.toggle("is-visible", !internalPage.hidden);
    if (!internalPage.hidden) {
      const page = current.url.slice("nightshift://".length);
      // The main render function runs for unrelated tab and frame updates too.
      // Rebuilding the page each time discarded an open plugin settings panel
      // and installed another document-level registration listener.
      if (page !== "plugins" || internalPage.dataset.renderedPage !== page) renderInternalPage(page);
    } else {
      delete internalPage.dataset.renderedPage;
      pluginSettingsPanels.clear();
    }
    // Pick the line once per visit, because render() runs for many other updates.
    if (internalNewTab && !homeShown) heroTagline.textContent = lateLine() || defaultTagline;
    homeShown = internalNewTab;
    homeView.classList.toggle("hidden", !internalNewTab);
    pageLoading.hidden = !(current?.url && !isInternalUrl(current.url) && current.loading);
    const currentUrl = current?.url || "";
    const currentHost = isInternalUrl(currentUrl) ? "" : hostnameOf(currentUrl);
    const currentPreferred = preferredTransportFor(currentUrl);
    const currentAlternate = currentPreferred === "libcurl" ? "epoxy" : "libcurl";
    const alternateLabel = currentAlternate === "epoxy" ? "Epoxy" : "libcurl";
    const aiSite = Boolean(currentHost && AI_HOSTS.has(currentHost));
    const onionSite = Boolean(currentHost && /\.onion$/i.test(currentHost));
    pageLoadingNote.textContent = current?.slowLoading
      ? onionSite
        ? "Onion sites route through the Tor network and can be slow. Hang tight — this usually takes longer than a normal site."
        : aiSite
          ? `AI apps stream replies over WebSockets. Try ${alternateLabel} if this stays here.`
          : "Still loading. Large sites can take a moment; the alternate transport may help."
      : onionSite
        ? "Connecting through the Tor network — onion sites can take a while to load."
        : "Large sites can take a moment.";
    // Switching transport can't help an onion site: both transports terminate
    // at the same server-side Tor route, so hide the retry for .onion.
    alternateTransportButton.hidden = !current?.slowLoading || onionSite;
    alternateTransportButton.textContent = `Retry with ${alternateLabel}`;
    const historyIndex = current?.historyIndex ?? -1;
    backButton.disabled = !current?.url || historyIndex <= 0;
    forwardButton.disabled = !current?.url || historyIndex >= (current?.history.length ?? 1) - 1;
    // Rendering can be triggered by frame events while the user is typing.
    // Keep the in-progress address instead of replacing it with the old URL.
    if (document.activeElement !== address) address.value = current?.url || "";
    const currentBookmarked = Boolean(current?.url && bookmarks.some(item => item.url === current.url));
    bookmarkButton.classList.toggle("saved", currentBookmarked);
    bookmarkButton.setAttribute("aria-pressed", String(currentBookmarked));
    renderBookmarks();
    renderShortcuts();
  }

  function getQuickSwitcherItems() {
    const items = [];
    tabs.forEach(tab => items.push({
      kind: "Tab",
      title: tab.title || "New tab",
      detail: tab.url || "NightShift new tab",
      url: tab.url || INTERNAL_NEW_TAB,
      tabId: tab.id,
      active: tab.id === activeId,
    }));
    bookmarks.forEach(item => items.push({
      kind: "Bookmark",
      title: item.title || hostnameOf(item.url) || item.url,
      detail: item.url,
      url: item.url,
    }));
    browsingHistory.forEach(item => items.push({
      kind: "History",
      title: item.title || hostnameOf(item.url) || item.url,
      detail: item.url,
      url: item.url,
    }));
    INTERNAL_URLS.forEach(url => items.push({
      kind: "NightShift",
      title: internalTitleFor(url),
      detail: url,
      url,
    }));
    return items;
  }

  function renderQuickSwitcherResults() {
    const query = quickSwitcherInput.value.trim().toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const matches = quickSwitcherItems
      .map((item, order) => {
        const title = item.title.toLowerCase();
        const detail = item.detail.toLowerCase();
        const haystack = `${item.kind.toLowerCase()} ${title} ${detail}`;
        if (terms.some(term => !haystack.includes(term))) return null;
        const score = (item.active ? 20 : 0)
          + (title === query && query ? 100 : 0)
          + (query && title.startsWith(query) ? 50 : 0)
          + terms.reduce((total, term) => total + (title.includes(term) ? 10 : 0) + (detail.includes(term) ? 2 : 0), 0);
        return { item, order, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, 30);

    quickSwitcherMatches = matches.map(({ item }) => item);
    quickSwitcherResults.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "quick-switcher-empty";
      empty.textContent = "No matching tabs, bookmarks, history, or pages.";
      quickSwitcherResults.append(empty);
      quickSwitcherInput.removeAttribute("aria-activedescendant");
      quickSwitcherIndex = 0;
      return;
    }

    quickSwitcherIndex = Math.min(quickSwitcherIndex, matches.length - 1);
    matches.forEach(({ item }, index) => {
      const option = document.createElement("button");
      option.id = `quick-switcher-option-${index}`;
      option.type = "button";
      option.className = `quick-switcher-option${index === quickSwitcherIndex ? " selected" : ""}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(index === quickSwitcherIndex));
      const copy = document.createElement("span");
      copy.className = "quick-switcher-option-copy";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const detail = document.createElement("small");
      detail.textContent = item.detail;
      copy.append(title, detail);
      const kind = document.createElement("span");
      kind.className = "quick-switcher-kind";
      kind.textContent = item.kind;
      option.append(copy, kind);
      option.addEventListener("click", () => selectQuickSwitcherItem(item));
      quickSwitcherResults.append(option);
    });
    quickSwitcherInput.setAttribute("aria-activedescendant", `quick-switcher-option-${quickSwitcherIndex}`);
    quickSwitcherResults.querySelector(`#quick-switcher-option-${quickSwitcherIndex}`)?.scrollIntoView({ block: "nearest" });
  }

  function openQuickSwitcher() {
    quickSwitcherItems = getQuickSwitcherItems();
    quickSwitcherIndex = 0;
    quickSwitcherPreviousFocus = document.activeElement;
    quickSwitcher.hidden = false;
    quickSwitcherInput.setAttribute("aria-expanded", "true");
    quickSwitcherInput.value = "";
    renderQuickSwitcherResults();
    quickSwitcherInput.focus();
  }

  function closeQuickSwitcher(restoreFocus = true) {
    quickSwitcher.hidden = true;
    quickSwitcherInput.setAttribute("aria-expanded", "false");
    quickSwitcherInput.removeAttribute("aria-activedescendant");
    quickSwitcherInput.blur();
    if (restoreFocus && quickSwitcherPreviousFocus instanceof HTMLElement) quickSwitcherPreviousFocus.focus();
    quickSwitcherPreviousFocus = null;
  }

  function selectQuickSwitcherItem(item) {
    closeQuickSwitcher(false);
    if (item.tabId) activate(item.tabId);
    else navigate(item.url);
  }

  quickSwitcherInput.addEventListener("input", () => {
    quickSwitcherIndex = 0;
    renderQuickSwitcherResults();
  });
  quickSwitcher.addEventListener("click", event => {
    if (event.target === quickSwitcher) closeQuickSwitcher();
  });

  function renderInternalPage(page) {
    if (page !== "plugins") pluginSettingsPanels.clear();
    const headings = {
      history: ["History", "Search pages you’ve opened in this browser."],
      downloads: ["Downloads", "Files you’ve saved through NightShift, tracked in this browser."],
      bookmarks: ["Bookmarks", "Your saved pages, stored in this browser."],
      about: ["About NightShift", "A browser built for private, flexible browsing."],
      privacy: ["Privacy", "How NightShift handles browser data and connections."],
      diagnostics: ["Diagnostics", "Connection details and recent browser errors."],
      shortcuts: ["Keyboard shortcuts", "Quick ways to move around NightShift."],
      plugins: ["Plugins", "Manage plugins installed by this NightShift server."],
      moon: ["Tonight’s moon", "Worked out on your device. Nothing was requested."],
      secrets: ["Secrets", "What you’ve found around NightShift. Saved only in this browser."],
      help: ["Help", "Quick links and guidance for using NightShift."],
    };
    const [title, description] = headings[page] || headings.help;
    const shell = document.createElement("div");
    shell.className = "internal-content";
    const heading = document.createElement("header");
    heading.className = "internal-heading";
    const kicker = document.createElement("span");
    kicker.className = "settings-kicker";
    kicker.textContent = "NIGHTSHIFT / INTERNAL PAGE";
    const h1 = document.createElement("h1");
    h1.textContent = title;
    const intro = document.createElement("p");
    intro.textContent = description;
    heading.append(kicker, h1, intro);
    shell.append(heading);

    const list = document.createElement("div");
    list.className = "internal-list";
    const addRow = (label, detail, url, actionLabel = "Open") => {
      const row = document.createElement("article");
      row.className = "internal-row";
      const copy = document.createElement("div");
      copy.className = "internal-row-copy";
      const strong = document.createElement("strong");
      strong.textContent = label;
      const small = document.createElement("small");
      small.textContent = detail;
      copy.append(strong, small);
      row.append(copy);
      if (url) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "settings-add";
        button.textContent = actionLabel;
        button.addEventListener("click", () => navigate(url));
        row.append(button);
      }
      list.append(row);
    };
    const addNote = text => {
      const note = document.createElement("p");
      note.className = "internal-note";
      note.textContent = text;
      list.append(note);
    };
    if (page === "history") {
      const search = document.createElement("input");
      search.type = "search";
      search.className = "history-search";
      search.placeholder = "Search history";
      search.setAttribute("aria-label", "Search browsing history");
      search.value = historySearch;
      list.append(search);
      const results = document.createElement("div");
      results.className = "history-results";
      list.append(results);
      const renderHistoryResults = () => {
        results.replaceChildren();
        const query = historySearch.trim().toLowerCase();
        const entries = browsingHistory.filter(entry => !query || `${entry.title} ${entry.url}`.toLowerCase().includes(query));
        if (!entries.length) {
          const empty = document.createElement("p");
          empty.className = "internal-note";
          empty.textContent = browsingHistory.length ? "No history matches that search." : "No web pages have been opened yet.";
          results.append(empty);
        }
        entries.forEach(entry => {
          let dateLabel = entry.visitedAt;
          try { dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.visitedAt)); } catch {}
          addRow(entry.title || hostnameOf(entry.url) || entry.url, `${entry.url} · ${dateLabel}`, entry.url);
          results.append(list.lastElementChild);
        });
      };
      search.addEventListener("input", () => { historySearch = search.value; renderHistoryResults(); });
      renderHistoryResults();
      if (browsingHistory.length) {
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "settings-add";
        clear.textContent = "Clear history";
        clear.addEventListener("click", () => {
          clearBrowsingHistory();
          renderInternalPage("history");
        });
        list.insertBefore(clear, results);
      }
    } else if (page === "downloads") {
      if (!downloads.length) {
        addNote("No downloads yet. Files you save through NightShift will appear here.");
      } else {
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "settings-add";
        clear.textContent = "Clear downloads";
        clear.addEventListener("click", () => { clearDownloads(); renderInternalPage("downloads"); });
        list.append(clear);
        downloads.forEach(entry => {
          let dateLabel = entry.downloadedAt;
          try { dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.downloadedAt)); } catch {}
          const detail = [formatBytes(entry.size), entry.url, dateLabel].filter(Boolean).join(" · ");
          addRow(entry.filename, detail, entry.url || "", "Open source");
        });
      }
    } else if (page === "bookmarks") {
      if (!bookmarks.length) addNote("No bookmarks saved yet. Open a web page and select the bookmark icon to save it.");
      bookmarks.forEach((item, index) => {
        addRow(item.title || hostnameOf(item.url), item.url, item.url);
        const row = list.lastElementChild;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "shortcut-remove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${item.title || item.url}`);
        remove.addEventListener("click", () => { bookmarks.splice(index, 1); saveBookmarks(); render(); });
        row.append(remove);
      });
    } else if (page === "plugins") {
      addNote("Plugins can add browser features or change the interface. Only install plugins from sources you trust. Changes take effect after the page reloads.");
      const enabledPlugins = loadPluginPreferences();
      fetch(window.NightShiftWisp.pluginsUrl, { cache: "no-store" }).then(response => {
        if (!response.ok) throw new Error("Plugin list unavailable");
        return response.json();
      }).then(plugins => {
        if (!Array.isArray(plugins) || !plugins.length) {
          addNote("No plugins are installed. Server administrators can install plugin stores with setup.sh --plugins.");
          return;
        }
        plugins.forEach(plugin => {
          const row = document.createElement("article");
          row.className = "internal-row plugin-row";
          const copy = document.createElement("div");
          copy.className = "internal-row-copy";
          const name = document.createElement("strong");
          name.textContent = plugin.name;
          const detail = document.createElement("small");
          detail.textContent = [plugin.description, plugin.version && `Version ${plugin.version}`].filter(Boolean).join(" · ") || plugin.id;
          copy.append(name, detail);
          const label = document.createElement("label");
          label.className = "plugin-toggle";
          const toggle = document.createElement("input");
          toggle.type = "checkbox";
          toggle.checked = enabledPlugins[plugin.id] !== false;
          toggle.setAttribute("aria-label", `Enable ${plugin.name}`);
          toggle.addEventListener("change", () => {
            enabledPlugins[plugin.id] = toggle.checked;
            savePluginPreferences(enabledPlugins);
            location.reload();
          });
          label.append(toggle, document.createElement("span"));
          row.append(copy, label);
          list.append(row);

          if (plugin.hasSettings) {
            const settingsButton = document.createElement("button");
            settingsButton.type = "button";
            settingsButton.className = "settings-add";
            settingsButton.textContent = "Settings";
            settingsButton.setAttribute("aria-expanded", "false");
            const settingsPanel = document.createElement("section");
            settingsPanel.className = "plugin-settings-panel";
            settingsPanel.hidden = true;
            const settingsContent = document.createElement("div");
            settingsPanel.append(settingsContent);
            const renderSettings = () => {
              settingsContent.replaceChildren();
              const renderer = pluginSettingsRenderers.get(plugin.id);
              if (!renderer) {
                const message = document.createElement("p");
                message.className = "internal-note";
                message.textContent = "This plugin's settings are still loading. Try again in a moment.";
                settingsContent.append(message);
                return;
              }
              try {
                renderer({
                  container: settingsContent,
                  settings: getPluginSettings(plugin.id),
                  save: settings => savePluginSettings(plugin.id, settings),
                });
              } catch (error) {
                const message = document.createElement("p");
                message.className = "internal-note";
                message.textContent = `Could not open plugin settings: ${error.message || error}`;
                settingsContent.append(message);
              }
            };
            settingsButton.addEventListener("click", () => {
              settingsPanel.hidden = !settingsPanel.hidden;
              settingsButton.setAttribute("aria-expanded", String(!settingsPanel.hidden));
              if (!settingsPanel.hidden) renderSettings();
            });
            pluginSettingsPanels.set(plugin.id, () => {
              if (internalPage.dataset.renderedPage === "plugins" && !settingsPanel.hidden) renderSettings();
            });
            if (!settingsPanel.hidden) renderSettings();
            row.append(settingsButton);
            list.append(settingsPanel);
          }
        });
      }).catch(() => addNote("Could not load the installed plugin list."));
    } else if (page === "about") {
      if (window.NightShiftWisp.isStatic) addNote("Static Edition: this copy runs entirely in your browser and connects to the Wisp server you choose.");
      const updates = window.NightShiftUpdates.status();
      if (updates.version) {
        if (updates.state === "outdated") {
          addRow("A newer version is available", `This copy is ${updates.version}. The newest is ${updates.latest}.`, UPDATE_HELP_URL, "How to update");
          addNote("If this is your copy:\n• GitHub Pages: open your fork on GitHub and choose Sync fork.\n• Render, made with the Deploy button: open the site in Render and choose Manual Deploy.\n• Render, made from your own fork: choose Sync fork on GitHub.\nIf it belongs to someone else, let them know.");
        } else {
          addRow(`Version ${updates.version}`, { current: "This is the newest version.", unknown: "Could not check for a newer version. NightShift tries once a day.", off: "This site is always the newest version." }[updates.state]);
        }
      }
      addNote("NightShift routes web pages through the configured proxy connection. The project source and release notes are available here:");
      addNote("AI usage: NightShift is developed with the help of AI coding assistants (Anthropic's Claude Code). The maintainer directs the work, and commits made with its help are credited as co-authored.");
      addRow("NightShift source", "GitHub repository", "https://github.com/NightShift-Network/NightShift-source");
      addRow("Created by palmtree890", "GitHub profile", "https://github.com/palmtree890");
    } else if (page === "moon") {
      const news = easterEggs?.discover("moon");
      if (news) notify(news, 5000);
      easterEggs?.renderMoon(list);
    } else if (page === "secrets") {
      easterEggs?.renderSecrets(list);
    } else if (page === "privacy") {
      addNote(`History, downloads, bookmarks, shortcuts, search preferences, cloaking options, and transport preferences are stored in this browser’s local storage. ${window.NightShiftAnalytics.state() === "on" ? "NightShift also counts usage with its own Umami analytics server. You can turn that off in Settings, under Privacy & safety." : "Usage stats are off, so nothing is sent to NightShift’s analytics server."} Browsing destinations are requested through the ${window.NightShiftWisp.isStatic ? "Wisp server you chose" : "NightShift server"}, which can see destination connection details. Avoid entering sensitive information unless you trust the server operator.`);
      if (window.NightShiftUpdates.enabled) addNote("Once a day, this copy asks GitHub for NightShift’s newest version number. GitHub can see your IP address and this site’s address, but not what you browse.");
      addNote(sessionOnly
        ? "Session-only history is on: your history and downloads are kept in memory only and are never written to this browser. They clear when the tab closes."
        : "Turn on session-only history in Settings to keep history and downloads in memory only — useful on a shared machine. You can also set a panic key and clear browsing data from Settings.");
      addRow("Review browser settings", "Search, transport, cloaking, privacy, and backup", INTERNAL_SETTINGS);
    } else if (page === "diagnostics") {
      addNote(buildDiagnostics());
      if (diagnosticErrors.length) {
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "settings-add";
        clear.textContent = "Clear recent errors";
        clear.addEventListener("click", () => { diagnosticErrors.length = 0; renderInternalPage("diagnostics"); });
        list.prepend(clear);
      }
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "settings-add";
      copy.textContent = "Copy diagnostics";
      copy.addEventListener("click", copyDiagnostics);
      list.append(copy);
    } else if (page === "shortcuts") {
      [
        ["Focus address bar", "Ctrl / ⌘ + L", ""],
        ["Open a new tab", "Ctrl / ⌘ + Shift + T", ""],
        ["Close the current tab", "Ctrl / ⌘ + W; Ctrl + Alt + W", ""],
        ["Bookmark or remove this page", "Ctrl / ⌘ + D", ""],
        ["Find on this page", "Ctrl / ⌘ + F", ""],
        ["Clear browsing data", "Ctrl / ⌘ + Shift + Delete", ""],
        ["Open Settings", "Ctrl / ⌘ + ,", INTERNAL_SETTINGS],
        ["Open quick switcher", "Ctrl / ⌘ + K", ""],
        ["Open History", "Ctrl / ⌘ + H", "nightshift://history"],
        ["Open Bookmarks", "Ctrl / ⌘ + Shift + B", "nightshift://bookmarks"],
        ["Switch to next / previous tab", "Ctrl / ⌘ + Tab; Ctrl / ⌘ + Shift + Tab", ""],
        ["Switch to a tab by number", "Ctrl / ⌘ + 1–8; 9 selects the last tab", ""],
        ["Go back / forward", "Alt + ← / →", ""],
      ].forEach(([label, detail, url]) => addRow(label, detail, url));
      if (privacySettings.panicKey) addRow("Panic — leave NightShift instantly", `Press ${describeKey(privacySettings.panicKey)}`, "");
      addRow("Manage quick access", "Edit the sites shown on the new tab page", INTERNAL_SETTINGS);
    } else {
      addNote("Use the address bar to open a website or enter an internal NightShift page. History, bookmarks, and settings are stored locally in this browser.");
      INTERNAL_PAGES.forEach(route => addRow(route[0].toUpperCase() + route.slice(1), `nightshift://${route}`, `nightshift://${route}`));
      addRow("Open Settings", "Change search, transport, cloaking, and quick access", INTERNAL_SETTINGS);
    }
    shell.append(list);
    internalPage.replaceChildren(shell);
    internalPage.dataset.renderedPage = page;
  }

  function renderBookmarks() {
    bookmarkItems.replaceChildren();
    bookmarksBar.hidden = bookmarks.length === 0;
    bookmarks.forEach((saved, index) => {
      const item = document.createElement("span");
      item.className = "bookmark-item";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "bookmark-link";
      open.textContent = saved.title || new URL(saved.url).hostname;
      open.title = saved.url;
      open.addEventListener("click", () => navigate(saved.url));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "bookmark-remove";
      remove.textContent = "×";
      remove.title = `Remove ${saved.title || saved.url}`;
      remove.setAttribute("aria-label", remove.title);
      remove.addEventListener("click", () => {
        bookmarks.splice(index, 1);
        saveBookmarks();
        render();
      });
      item.append(open, remove);
      bookmarkItems.append(item);
    });
  }

  function renderShortcuts() {
    shortcutList.replaceChildren();
    document.querySelector(".section-count").textContent = String(shortcuts.length).padStart(2, "0");
    shortcuts.forEach(site => {
      const button = document.createElement("button");
      button.className = "shortcut";
      button.type = "button";
      button.title = site.url;
      const mark = document.createElement("span");
      mark.className = "shortcut-icon custom-shortcut-icon";
      mark.textContent = (site.name.trim()[0] || "•").toUpperCase();
      const copy = document.createElement("span");
      copy.className = "shortcut-copy";
      const name = document.createElement("strong");
      name.textContent = site.name;
      const url = document.createElement("small");
      url.textContent = site.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
      copy.append(name, url);
      const arrow = document.createElement("span");
      arrow.className = "shortcut-arrow";
      arrow.textContent = "↗";
      button.append(mark, copy, arrow);
      button.addEventListener("click", () => navigate(site.url));
      shortcutList.append(button);
    });
  }

  function renderShortcutEditor(items = shortcuts) {
    shortcutEditor.replaceChildren();
    items.forEach((site, index) => {
      const row = document.createElement("div");
      row.className = "shortcut-editor-row";
      const name = document.createElement("input");
      name.className = "settings-input shortcut-name";
      name.type = "text";
      name.maxLength = 32;
      name.placeholder = "Site name";
      name.setAttribute("aria-label", `Site ${index + 1} name`);
      name.value = site.name || "";
      const url = document.createElement("input");
      url.className = "settings-input shortcut-url";
      url.type = "text";
      url.placeholder = "https://example.com";
      url.setAttribute("aria-label", `Site ${index + 1} address`);
      url.value = site.url || "";
      const remove = document.createElement("button");
      remove.className = "shortcut-remove";
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove site ${index + 1}`);
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        const current = readShortcutEditor();
        current.splice(index, 1);
        renderShortcutEditor(current);
      });
      row.append(name, url, remove);
      shortcutEditor.append(row);
    });
  }

  function readShortcutEditor() {
    return [...shortcutEditor.querySelectorAll(".shortcut-editor-row")].map(row => ({
      name: row.querySelector(".shortcut-name").value.trim(),
      url: row.querySelector(".shortcut-url").value.trim(),
    }));
  }

  function activate(id) {
    if (!tabs.some(tab => tab.id === id)) return;
    const nextTab = tabs.find(tab => tab.id === id);
    if (fullscreenMode && (!nextTab.url || isInternalUrl(nextTab.url))) exitFullscreenMode();
    closeFind();
    activeId = id;
    startFrameWatcher(tabs.find(tab => tab.id === id));
    render();
  }

  function createTab(url = INTERNAL_NEW_TAB, restored = null) {
    const id = restored?.id ?? nextId++;
    nextId = Math.max(nextId, id + 1);
    const frame = document.createElement("iframe");
    frame.className = "browser-frame";
    frame.setAttribute("title", "Browser page");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.addEventListener("load", () => {
      const tab = tabs.find(item => item.id === id);
      if (!tab || !tab.url) return;
      try {
        const frameDocument = tab.frame.contentDocument;
        if (frameDocument && tab.shortcutDocument !== frameDocument) {
          tab.shortcutDocument?.removeEventListener("keydown", handleKeyboardShortcuts, true);
          frameDocument.addEventListener("keydown", handleKeyboardShortcuts, true);
          tab.shortcutDocument = frameDocument;
        }
      } catch {}
      const dest = decodeFrameUrl(tab.frame);
      if (dest && dest !== tab.frameUrl) recordFrameDestination(tab, dest);
      clearTimeout(tab.loadingTimer);
      tab.loading = false;
      tab.slowLoading = false;
      if (tab.title === "Loading…") {
        // Proxied frames are same-origin, so the document title is readable.
        let pageTitle = "";
        try { pageTitle = tab.frame.contentDocument?.title?.trim() || ""; } catch {}
        tab.title = pageTitle || new URL(tab.url).hostname.replace(/^www\./, "");
      }
      updateHistoryVisitTitle(tab.historyEntryIds?.[tab.historyIndex], tab.title);
      updateBookmarkForTab(tab);
      rememberSiteTransport(tab.url, activeTransport);
      render();
    });
    framesEl.append(frame);
    const tab = { id, url: "", title: "New tab", frame, browserFrame: null, history: [], historyEntryIds: [], historyIndex: -1, loading: false, slowLoading: false, loadingTimer: null, frameUrl: "", locationTimer: null };
    tabs.push(tab);
    activeId = id;
    startFrameWatcher(tab);
    if (url) navigate(url);
    else render();
    return tab;
  }

  function closeTab(id) {
    const index = tabs.findIndex(tab => tab.id === id);
    if (index < 0) return;
    clearInterval(tabs[index].locationTimer);
    tabs[index].frame.remove();
    tabs.splice(index, 1);
    if (!tabs.length) createTab();
    else if (activeId === id) activate(tabs[Math.min(index, tabs.length - 1)].id);
    else render();
  }

  function normalizeInput(value) {
    const input = value.trim();
    if (!input) return "";
    if (/^nightshift:\/\/[a-z]+\/?$/i.test(input)) {
      const route = input.toLowerCase().replace(/\/$/, "");
      if (isInternalUrl(route)) return route;
    }
    if (/^(https?:\/\/|about:)/i.test(input)) return input;
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?:#]|$)/i.test(input) || /^[^\s]+\.[a-z]{2,}(:\d+)?([/?:#]|$)/i.test(input)) {
      // Onion services are almost always served over plain HTTP, so default
      // bare *.onion input to http:// rather than https://.
      const host = input.split(/[/?#]/)[0].replace(/:\d+$/, "");
      return `${/\.onion$/i.test(host) ? "http" : "https"}://${input}`;
    }
    const template = searchSettings.engine === "custom" ? searchSettings.endpoint : SEARCH_ENGINES[searchSettings.engine];
    if (!template || (!template.includes("%s") && !template.includes("{query}"))) {
      notify("Set a search URL template with %s in Settings.");
      return "";
    }
    const encoded = encodeURIComponent(input);
    const searchUrl = template.replaceAll("%s", encoded).replaceAll("{query}", encoded);
    try {
      const parsed = new URL(searchUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Unsupported protocol");
      return parsed.href;
    } catch {
      notify("That search URL is invalid. Check it in Settings.");
      return "";
    }
  }

  async function getBrowserController() {
    if (!controllerPromise) controllerPromise = (async () => {
      if (!("serviceWorker" in navigator)) throw new Error("Service workers are unavailable");
      const registration = await navigator.serviceWorker.register("/sw.js", { type: "classic", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const serviceworker = navigator.serviceWorker.controller || registration.active;
      if (!serviceworker) throw new Error("Scramjet service worker is not active");
      const transport = await makeTransport(browserTransport);
      activeTransport = browserTransport;
      const { Controller, config } = window.$scramjetController;
      config.injectPath = "/controller/controller.inject.js";
      config.scramjetPath = "/scram/scramjet.js";
      config.wasmPath = "/scram/scramjet.wasm";
      const controller = new Controller({
        serviceworker,
        transport,
        scramjetConfig: {
          flags: {
            captureErrors: true,
            cleanErrors: true,
            syncxhr: syncXhr,
          },
        },
      });
      await controller.wait();
      return controller;
    })();
    return controllerPromise;
  }

  const transportLoads = new Map();
  async function makeTransport(kind) {
    if (!transportLoads.has(kind)) {
      const path = kind === "epoxy" ? "/epoxy/index.js" : "/libcurl/index.js";
      transportLoads.set(kind, new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = path;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Could not load ${kind} transport`));
        document.head.append(script);
      }));
    }
    await transportLoads.get(kind);
    if (kind === "epoxy") return new window.EpoxyTransport.default({ wisp: window.NightShiftWisp.current() });
    return new window.LibcurlTransport.LibcurlClient({ wisp: window.NightShiftWisp.current() });
  }

  // Scramjet stringifies a missing history URL, so a page calling
  // history.replaceState(state, "") lands on "/undefined", which Back then
  // reopens (DuckDuckGo treats that path as a search). Pass the current URL.
  function fixHistoryUrls(client) {
    client.Proxy(["History.prototype.pushState", "History.prototype.replaceState"], {
      apply(ctx) {
        if (ctx.args.length < 2 || (ctx.args[2] !== undefined && ctx.args[2] !== null)) return;
        ctx.args[2] = (client.box.histories.get(ctx.this) || client).url.href;
      },
    });
  }

  // Browsers fetch <a download> links without consulting the service worker,
  // so proxied ones would hit the NightShift server and fail. Load them as
  // navigations instead, tagged through Scramjet's $dest parameter so the
  // response hook can turn them into attachments.
  const DOWNLOAD_DESTINATION = "nightshift-download:";

  function saveProxiedLink(client, url, filename) {
    if (/^(blob|data):/i.test(url)) {
      // Object URLs are created on this origin; Scramjet only masks them.
      const link = document.createElement("a");
      link.href = /^blob:/i.test(url) ? `blob:${location.origin}${new URL(url.slice(5)).pathname}` : url;
      link.download = filename;
      link.click();
      recordDownload(filename, "");
      return;
    }
    const target = new URL(client.rewriteUrl(url, { destination: DOWNLOAD_DESTINATION + filename }));
    // Scramjet derives the Referer from this still-encoded page address.
    target.searchParams.set("$rfs", client.global.location.href);
    const loader = document.createElement("iframe");
    loader.hidden = true;
    loader.src = target.href;
    document.body.append(loader);
    setTimeout(() => loader.remove(), 300_000);
  }

  function interceptDownloadLinks(client, win) {
    // Use this realm's unhooked methods so the page cannot observe them.
    const { addEventListener, removeEventListener } = EventTarget.prototype;
    const { getAttribute, setAttribute, removeAttribute } = Element.prototype;
    const isDownloadLink = node => node?.localName === "a" && node.hasAttribute("download") && /^(https?|blob|data):/i.test(node.href);

    const onCapture = event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.composedPath().find(isDownloadLink);
      if (!link) return;
      const target = event.currentTarget;
      const { preventDefault, stopPropagation, stopImmediatePropagation } = event;
      let cancelled = false;
      let handled = false;
      const save = () => {
        if (handled || event.defaultPrevented) return;
        handled = true;
        const url = link.href;
        const filename = link.getAttribute("download") || "";
        if (event.cancelable) preventDefault.call(event);
        else {
          // Scripts may dispatch a click that cannot be cancelled. Drop the
          // href until the dispatch ends so the browser has nothing to follow.
          const href = getAttribute.call(link, "href");
          removeAttribute.call(link, "href");
          setTimeout(() => setAttribute.call(link, "href", href), 0);
        }
        // Wait for the dispatch to end: a handler that stopped propagation may
        // still cancel the click afterwards.
        setTimeout(() => {
          if (cancelled) return;
          try {
            saveProxiedLink(client, url, filename);
          } catch (error) {
            console.error(error);
            notify("Could not download this file.");
          }
        }, 0);
      };
      // Registered per click so it runs after the page's own listeners.
      addEventListener.call(target, "click", save, { once: true });
      setTimeout(() => removeEventListener.call(target, "click", save), 0);
      event.preventDefault = () => { cancelled = event.cancelable; preventDefault.call(event); };
      event.stopPropagation = () => { stopPropagation.call(event); save(); };
      event.stopImmediatePropagation = () => { stopImmediatePropagation.call(event); save(); };
    };
    addEventListener.call(win, "click", onCapture, true);

    // Download helpers often click a link that was never added to the page, so
    // its event does not reach the window.
    const watchDetached = {
      apply(ctx) {
        const node = ctx.this;
        if (!isDownloadLink(node) || node.isConnected) return;
        addEventListener.call(node, "click", onCapture, true);
        try { ctx.call(); } finally { removeEventListener.call(node, "click", onCapture, true); }
      },
    };
    client.Proxy("HTMLElement.prototype.click", watchDetached);
    client.Proxy("EventTarget.prototype.dispatchEvent", watchDetached);
  }

  // Links with target="_blank" and window.open() would otherwise spawn a real
  // browser tab, outside NightShift. Open them as a NightShift tab instead.
  function interceptNewWindows(client, win) {
    const { addEventListener } = EventTarget.prototype;
    const isNewWindowTarget = value => /^_(blank|new)$/i.test(String(value || "").trim());
    const openHere = value => {
      let url;
      try { url = new URL(String(value), client.url.href); } catch { return false; }
      if (!/^https?:$/.test(url.protocol)) return false;
      createTab(url.href);
      return true;
    };
    addEventListener.call(win, "click", event => {
      if (event.defaultPrevented || event.button) return;
      const link = event.composedPath().find(node => node?.localName === "a" && node.hasAttribute("href"));
      if (!link || !isNewWindowTarget(link.getAttribute("target")) || link.hasAttribute("download")) return;
      if (openHere(link.href)) event.preventDefault();
    });
    client.Proxy("window.open", {
      apply(ctx) {
        const [url, target] = ctx.args;
        if (!url || (target !== undefined && target !== "" && !isNewWindowTarget(target))) return;
        if (openHere(url)) ctx.return(null);
      },
    });
  }

  function installFrameHooks(browserFrame) {
    const { Tap } = window.$scramjet;
    const { init, fetch: fetchHooks } = browserFrame.hooks;
    Tap.tap(init.post, ({ window: win, client }) => {
      fixHistoryUrls(client);
      interceptDownloadLinks(client, win);
      interceptNewWindows(client, win);
    });

    const downloads = new WeakMap();
    Tap.tap(fetchHooks.intercept, ({ parsed }) => {
      if (!parsed.destination.startsWith(DOWNLOAD_DESTINATION)) return;
      downloads.set(parsed, parsed.destination);
      // Send the request as an ordinary navigation (headers and cookies)…
      parsed.destination = "document";
    });
    Tap.tap(fetchHooks.preresponse, ({ parsed }) => {
      // …but keep Scramjet from rewriting the file that comes back.
      if (downloads.has(parsed)) parsed.destination = "";
    });
    Tap.tap(fetchHooks.response, ({ parsed }, { response }) => {
      const marker = downloads.get(parsed);
      if (!marker) return;
      const redirect = response.status >= 300 && response.status < 400 && response.headers.get("location");
      if (redirect) {
        const next = new URL(redirect);
        next.searchParams.set("$dest", marker);
        response.headers.set("location", next.href);
        return;
      }
      if (response.status < 200 || response.status >= 300) {
        notify(`Download failed (${response.status}).`);
        response.status = 204;
        response.statusText = "No Content";
        response.body = null;
        return;
      }
      let filename = marker.slice(DOWNLOAD_DESTINATION.length) || parsed.url.pathname.split("/").pop() || "download";
      try { filename = decodeURIComponent(filename); } catch {}
      const size = Number(response.headers.get("content-length"));
      recordDownload(filename, parsed.url.href, size);
      const disposition = response.headers.get("content-disposition") || "";
      if (/^\s*attachment/i.test(disposition) && /filename/i.test(disposition)) return;
      const encoded = encodeURIComponent(filename.replace(/[\\/]/g, "_")).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
      response.headers.set("content-disposition", `attachment; filename*=UTF-8''${encoded}`);
    });
  }

  async function getBrowserFrame(tab) {
    if (!tab.browserFrame) {
      const controller = await getBrowserController();
      const browserFrame = controller.createFrame(tab.frame);
      installFrameHooks(browserFrame);
      tab.browserFrame = browserFrame;
    }
    return tab.browserFrame;
  }

  async function navigate(value, options = {}) {
    const tab = activeTab();
    if (!tab) return;
    const target = normalizeInput(value);
    if (!target) return;
    if (!isInternalUrl(target) && window.NightShiftConnect && !window.NightShiftConnect.beforeOpening()) return;
    closeFind();
    if (fullscreenMode && isInternalUrl(target)) exitFullscreenMode();
    clearTimeout(tab.loadingTimer);
    if (!options.history) {
      tab.history = tab.history.slice(0, tab.historyIndex + 1);
      tab.historyEntryIds = (tab.historyEntryIds || []).slice(0, tab.historyIndex + 1);
      tab.history.push(target);
      tab.historyEntryIds.push(recordHistoryVisit(target));
      tab.historyIndex = tab.history.length - 1;
    }
    tab.url = target;
    tab.title = isInternalUrl(target) ? internalTitleFor(target) : "Loading…";
    tab.loading = !isInternalUrl(target);
    tab.slowLoading = false;
    if (isInternalUrl(target)) {
      tab.frameUrl = "";
      render();
      return;
    }
    tab.loadingTimer = setTimeout(() => {
      if (tab.loading) {
        tab.slowLoading = true;
        render();
      }
    }, 12_000);
    render();
    try {
      const browserFrame = await getBrowserFrame(tab);
      const wanted = preferredTransportFor(target);
      if (wanted !== activeTransport) await useTransport(wanted);
      browserFrame.go(target);
    } catch (error) {
      clearTimeout(tab.loadingTimer);
      tab.loading = false;
      tab.slowLoading = false;
      render();
      console.error(error);
      notify("Could not open this page. Check the browser connection and try again.");
      return;
    }
  }

  function goHistory(delta) {
    const tab = activeTab();
    if (!tab) return;
    const index = tab.historyIndex + delta;
    if (index < 0 || index >= tab.history.length) return;
    tab.historyIndex = index;
    navigate(tab.history[index], { history: true });
  }

  function activateRelativeTab(delta) {
    if (tabs.length < 2) return;
    const index = tabs.findIndex(tab => tab.id === activeId);
    const next = (index + delta + tabs.length) % tabs.length;
    activate(tabs[next].id);
  }

  function activateNumberedTab(number) {
    if (!tabs.length) return;
    const index = number === 9 ? tabs.length - 1 : number - 1;
    if (tabs[index]) activate(tabs[index].id);
  }

  document.querySelector("#address-form").addEventListener("submit", event => {
    event.preventDefault();
    navigate(address.value);
  });
  document.querySelector("#hero-form").addEventListener("submit", event => {
    event.preventDefault();
    navigate(heroAddress.value);
  });
  document.querySelector("#new-tab").addEventListener("click", () => createTab());
  document.querySelector("#back").addEventListener("click", () => goHistory(-1));
  document.querySelector("#forward").addEventListener("click", () => goHistory(1));
  document.querySelector("#reload").addEventListener("click", () => {
    const tab = activeTab();
    if (tab?.url) navigate(tab.url, { history: true });
  });
  document.querySelector("#home").addEventListener("click", () => {
    navigate(INTERNAL_NEW_TAB);
  });
  bookmarkButton.addEventListener("click", () => {
    const tab = activeTab();
    if (!tab?.url || isInternalUrl(tab.url)) { notify("Open a website to bookmark it."); return; }
    const index = bookmarks.findIndex(item => item.url === tab.url);
    if (index >= 0) {
      bookmarks.splice(index, 1);
      notify("Bookmark removed.");
    } else {
      bookmarks.push({
        url: tab.url,
        title: tab.title === "Loading…" ? new URL(tab.url).hostname.replace(/^www\./, "") : tab.title,
      });
      notify("Bookmark saved.");
    }
    saveBookmarks();
    render();
  });
  alternateTransportButton.addEventListener("click", async () => {
    const tab = activeTab();
    if (!tab?.url) return;
    const target = tab.url;
    const currentForSite = preferredTransportFor(target);
    const nextForSite = currentForSite === "libcurl" ? "epoxy" : "libcurl";
    alternateTransportButton.disabled = true;
    alternateTransportButton.textContent = "Switching transport…";
    try {
      // Pin this host to the alternate transport so the reload keeps it, and
      // a future visit starts with it. The global setting is left untouched.
      const host = hostnameOf(target);
      if (host) {
        siteTransports = { ...siteTransports, [host]: nextForSite };
        saveSiteTransports();
      }
      await useTransport(nextForSite);
      await navigate(target, { history: true });
    } catch (error) {
      console.error(error);
      notify("Could not switch transport. Check the browser connection and try again.");
    } finally {
      alternateTransportButton.disabled = false;
    }
  });
  function showCustomSearchSetting() {
    customSearchRow.hidden = searchEngineSelect.value !== "custom";
  }

  function updateSearchPlaceholder() {
    const labels = { duckduckgo: "DuckDuckGo", brave: "Brave Search", startpage: "Startpage", palmtree: "Palmtree Search", custom: "your search engine" };
    heroAddress.placeholder = `Search ${labels[searchSettings.engine] || "the web"} or enter an address`;
  }

  const ANALYTICS_HELP = {
    on: "Sends page visits and basic browser details to NightShift's own Umami server, to count how many people use it. Turning this off reloads NightShift.",
    off: "Usage stats are off. Nothing is sent.",
    owner: "The owner of this site hasn't turned on usage stats. Nothing is sent.",
    browser: "Your browser asks sites not to track you, so usage stats are off. Nothing is sent.",
    storage: "This browser blocks saved settings, so usage stats are off. Nothing is sent.",
  };

  function populateSettings() {
    searchEngineSelect.value = searchSettings.engine;
    browserTransportSelect.value = browserTransport;
    if (syncXhrCheckbox) syncXhrCheckbox.checked = syncXhr;
    cloakModeSelect.value = cloakMode;
    favoriteCloakModeSelect.value = favoriteCloakMode;
    cloakTitleInput.value = cloakSettings.title;
    cloakIconInput.value = cloakSettings.icon;
    cloakRedirectInput.value = cloakSettings.redirect;
    if (autoCloakCheckbox) autoCloakCheckbox.checked = Boolean(cloakSettings.autoCloak);
    if (appleTouchDisguiseCheckbox) appleTouchDisguiseCheckbox.checked = Boolean(appleTouchDisguise);
    if (sessionOnlyCheckbox) sessionOnlyCheckbox.checked = sessionOnly;
    const analytics = window.NightShiftAnalytics.state();
    analyticsCheckbox.checked = analytics === "on";
    analyticsCheckbox.disabled = !["on", "off"].includes(analytics);
    document.querySelector("#analytics-help").textContent = ANALYTICS_HELP[analytics];
    panicKeyDraft = privacySettings.panicKey;
    if (panicKeyInput) panicKeyInput.value = describeKey(privacySettings.panicKey);
    if (panicUrlInput) panicUrlInput.value = privacySettings.panicUrl;
    customSearchInput.value = searchSettings.endpoint;
    renderShortcutEditor();
    showCustomSearchSetting();
  }

  function openSettings() {
    populateSettings();
    settingsDialog.hidden = false;
    searchEngineSelect.focus();
  }

  function closeSettings() {
    navigate(INTERNAL_NEW_TAB);
  }

  function exportBackup() {
    const backup = {
      app: "NightShift",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        search: searchSettings,
        transport: browserTransport,
        shortcuts,
        cloaking: {
          mode: cloakMode,
          favorite: favoriteCloakMode,
          ...cloakSettings,
          appleTouchDisguise,
        },
        bookmarks,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nightshift-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Backup exported.");
  }

  function validateBackup(value) {
    const data = value?.settings;
    if (value?.app !== "NightShift" || value?.formatVersion !== 1 || !data || typeof data !== "object") throw new Error("This is not a supported NightShift backup.");
    const search = data.search;
    if (!search || !["duckduckgo", "brave", "startpage", "palmtree", "custom"].includes(search.engine) || typeof search.endpoint !== "string") throw new Error("The search engine settings are invalid.");
    if (search.engine === "custom") {
      if (!search.endpoint.includes("%s") && !search.endpoint.includes("{query}")) throw new Error("The custom search URL must contain %s or {query}.");
      try {
        const parsed = new URL(search.endpoint.replaceAll("%s", "query").replaceAll("{query}", "query"));
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      } catch { throw new Error("The custom search URL is invalid."); }
    }
    if (!["epoxy", "libcurl"].includes(data.transport)) throw new Error("The browser transport setting is invalid.");
    if (!Array.isArray(data.shortcuts) || data.shortcuts.length > 12) throw new Error("The quick access list is invalid.");
    const shortcuts = data.shortcuts.map(site => {
      if (!site || typeof site.name !== "string" || !site.name.trim() || typeof site.url !== "string") throw new Error("A quick access entry is invalid.");
      let parsed;
      try { parsed = new URL(site.url); } catch { throw new Error("A quick access address is invalid."); }
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Quick access addresses must use http or https.");
      return { name: site.name.trim().slice(0, 60), url: parsed.href };
    });
    const cloaking = data.cloaking;
    if (!cloaking || !["none", "about:blank", "blob"].includes(cloaking.mode) || typeof cloaking.title !== "string" || typeof cloaking.icon !== "string") throw new Error("The cloaking settings are invalid.");
    const favoriteCloakMode = ["about:blank", "blob"].includes(cloaking.favorite) ? cloaking.favorite : "about:blank";
    const cloakRedirect = cloaking.redirect === undefined ? "https://www.google.com/" : normalizeCloakRedirect(cloaking.redirect);
    if (!cloakRedirect) throw new Error("The cloaking redirect must be a valid http or https address.");
    if (!Array.isArray(data.bookmarks) || data.bookmarks.length > 500) throw new Error("The bookmarks list is invalid.");
    const bookmarks = data.bookmarks.map(item => {
      if (!item || typeof item.title !== "string" || typeof item.url !== "string") throw new Error("A bookmark entry is invalid.");
      let parsed;
      try { parsed = new URL(item.url); } catch { throw new Error("A bookmark address is invalid."); }
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Bookmark addresses must use http or https.");
      return { title: item.title.slice(0, 300), url: parsed.href };
    });
    return {
      search: { engine: search.engine, endpoint: search.endpoint.slice(0, 2048) },
      transport: data.transport,
      shortcuts,
      cloaking: {
        mode: cloaking.mode,
        favorite: favoriteCloakMode,
        title: cloaking.title.slice(0, 64) || "Nightshift",
        icon: cloaking.icon.slice(0, 2048),
        redirect: cloakRedirect,
        autoCloak: Boolean(cloaking.autoCloak),
        appleTouchDisguise: Boolean(cloaking.appleTouchDisguise),
      },
      bookmarks,
    };
  }

  async function importBackup(file) {
    try {
      if (file.size > 2_000_000) throw new Error("Backup file is too large.");
      const imported = validateBackup(JSON.parse(await file.text()));
      if (imported.transport !== browserTransport) {
        siteTransports = {};
        saveSiteTransports();
        if (controllerPromise) await useTransport(imported.transport);
      }
      searchSettings = imported.search;
      browserTransport = imported.transport;
      shortcuts = imported.shortcuts;
      cloakMode = imported.cloaking.mode;
      favoriteCloakMode = imported.cloaking.favorite;
      cloakSettings = {
        title: imported.cloaking.title,
        icon: imported.cloaking.icon,
        redirect: imported.cloaking.redirect,
        autoCloak: Boolean(imported.cloaking.autoCloak),
      };
      appleTouchDisguise = Boolean(imported.cloaking.appleTouchDisguise);
      bookmarks = imported.bookmarks;
      try {
        localStorage.setItem("nightshift-search-settings", JSON.stringify(searchSettings));
        localStorage.setItem(TRANSPORT_KEY, browserTransport);
        localStorage.setItem("nightshift-shortcuts", JSON.stringify(shortcuts));
        localStorage.setItem("nightshift-cloak-mode", cloakMode);
        localStorage.setItem("nightshift-favorite-cloak-mode", favoriteCloakMode);
        localStorage.setItem("nightshift-cloak-settings", JSON.stringify(cloakSettings));
        localStorage.setItem("nightshift-apple-touch-disguise", String(appleTouchDisguise));
        localStorage.setItem("nightshift-bookmarks", JSON.stringify(bookmarks));
      } catch { throw new Error("Browser storage is full; imported settings could not be saved."); }
      updateSearchPlaceholder();
      updateAppleTouchIcon(appleTouchDisguise);
      searchEngineSelect.value = searchSettings.engine;
      customSearchInput.value = searchSettings.endpoint;
      browserTransportSelect.value = browserTransport;
      cloakModeSelect.value = cloakMode;
      favoriteCloakModeSelect.value = favoriteCloakMode;
      cloakTitleInput.value = cloakSettings.title;
      cloakIconInput.value = cloakSettings.icon;
      cloakRedirectInput.value = cloakSettings.redirect;
      if (autoCloakCheckbox) autoCloakCheckbox.checked = Boolean(cloakSettings.autoCloak);
      if (appleTouchDisguiseCheckbox) appleTouchDisguiseCheckbox.checked = Boolean(appleTouchDisguise);
      renderShortcutEditor();
      showCustomSearchSetting();
      render();
      notify("Backup imported.");
    } catch (error) {
      console.error(error);
      notify(error instanceof Error ? error.message : "Could not import this backup.");
    }
  }

  document.querySelector(".settings-button").addEventListener("click", () => navigate(INTERNAL_SETTINGS));
  document.querySelector(".internal-links").addEventListener("click", event => {
    const link = event.target.closest("a[href^='nightshift://']");
    if (!link) return;
    event.preventDefault();
    navigate(link.getAttribute("href"));
  });
  document.querySelector("#settings-close").addEventListener("click", () => navigate(INTERNAL_NEW_TAB));
  document.querySelector("#settings-cancel").addEventListener("click", () => navigate(INTERNAL_NEW_TAB));
  searchEngineSelect.addEventListener("change", showCustomSearchSetting);
  document.querySelector("#export-settings").addEventListener("click", exportBackup);
  document.querySelector("#copy-diagnostics").addEventListener("click", copyDiagnostics);
  panicKeyInput?.addEventListener("keydown", event => {
    event.preventDefault();
    if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
    if (["Escape", "Backspace", "Delete"].includes(event.key)) { panicKeyDraft = ""; panicKeyInput.value = ""; return; }
    panicKeyDraft = event.key;
    panicKeyInput.value = describeKey(event.key);
  });
  document.querySelector("#panic-key-clear")?.addEventListener("click", () => { panicKeyDraft = ""; panicKeyInput.value = ""; });
  document.querySelector("#clear-browsing")?.addEventListener("click", quickClear);
  if (!window.NightShiftWisp.isStatic) fetch("/api/auth", { cache: "no-store" })
    .then(response => response.ok ? response.json() : null)
    .then(info => { if (info?.enabled) document.querySelector("#logout-section")?.removeAttribute("hidden"); })
    .catch(() => {});
  // A plain button, not a nested <form>: forms cannot nest, and a nested one
  // broke the settings form (Save button orphaned, Log out saved settings).
  document.querySelector("#logout-button")?.addEventListener("click", async () => {
    try {
      const response = await fetch("/logout", { method: "POST", credentials: "same-origin", redirect: "manual" });
      if (!response.ok && response.type !== "opaqueredirect") throw new Error(`Logout failed (${response.status})`);
    } catch (error) {
      console.error(error);
      notify("Could not log out. Try again.");
      return;
    }
    // Navigate this frame (works inside about:blank/blob cloaks too).
    location.assign("/");
  });
  const importSettingsFile = document.querySelector("#import-settings-file");
  document.querySelector("#import-settings").addEventListener("click", () => importSettingsFile.click());
  importSettingsFile.addEventListener("change", () => {
    const [file] = importSettingsFile.files || [];
    if (file) importBackup(file);
    importSettingsFile.value = "";
  });
  document.querySelector("#add-shortcut").addEventListener("click", () => {
    const current = readShortcutEditor();
    if (current.length >= 12) { notify("You can add up to 12 sites."); return; }
    current.push({ name: "", url: "" });
    renderShortcutEditor(current);
    shortcutEditor.lastElementChild?.querySelector(".shortcut-name").focus();
  });
  document.querySelector("#settings-form").addEventListener("submit", async event => {
    event.preventDefault();
    const engine = searchEngineSelect.value;
    const endpoint = customSearchInput.value.trim();
    if (engine === "custom") {
      if (!endpoint.includes("%s") && !endpoint.includes("{query}")) {
        notify("Add %s where the search terms should go.");
        customSearchInput.focus();
        return;
      }
      const example = endpoint.replaceAll("%s", "nightshift").replaceAll("{query}", "nightshift");
      try {
        const parsed = new URL(example);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Unsupported protocol");
      } catch {
        notify("Enter a valid http or https search URL.");
        customSearchInput.focus();
        return;
      }
    }
    const editedShortcuts = readShortcutEditor();
    const normalizedShortcuts = [];
    for (const site of editedShortcuts) {
      if (!site.name && !site.url) continue;
      if (!site.name || !site.url) {
        notify("Each quick access site needs both a name and an address.");
        return;
      }
      const rawUrl = /^(https?:\/\/)/i.test(site.url) ? site.url : `https://${site.url}`;
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Unsupported protocol");
        normalizedShortcuts.push({ name: site.name, url: parsed.href });
      } catch {
        notify(`Check the web address for ${site.name}.`);
        return;
      }
    }
    if (normalizedShortcuts.length > 12) {
      notify("You can add up to 12 sites.");
      return;
    }
    const cloakRedirect = normalizeCloakRedirect(cloakRedirectInput.value);
    if (!cloakRedirect) {
      notify("Enter a valid http or https page for the original tab redirect.");
      cloakRedirectInput.focus();
      return;
    }
    const newTransport = browserTransportSelect.value;
    const transportChanged = newTransport !== browserTransport;
    browserTransport = newTransport;
    try { localStorage.setItem(TRANSPORT_KEY, browserTransport); } catch {}
    if (transportChanged) {
      // An explicit global change takes precedence over remembered per-site
      // transports, so start fresh.
      siteTransports = {};
      saveSiteTransports();
    }
    const newSyncXhr = Boolean(syncXhrCheckbox?.checked);
    const syncXhrChanged = newSyncXhr !== syncXhr;
    syncXhr = newSyncXhr;
    try { localStorage.setItem(SYNC_XHR_KEY, String(syncXhr)); } catch {}
    shortcuts = normalizedShortcuts;
    try { localStorage.setItem("nightshift-shortcuts", JSON.stringify(shortcuts)); } catch {}
    appleTouchDisguise = Boolean(appleTouchDisguiseCheckbox?.checked);
    try { localStorage.setItem("nightshift-apple-touch-disguise", String(appleTouchDisguise)); } catch {}
    updateAppleTouchIcon(appleTouchDisguise);

    privacySettings = {
      panicKey: panicKeyDraft || "",
      panicUrl: normalizeCloakRedirect(panicUrlInput?.value) || "https://www.google.com/",
    };
    savePrivacySettings();
    const newSessionOnly = Boolean(sessionOnlyCheckbox?.checked);
    if (newSessionOnly !== sessionOnly) {
      sessionOnly = newSessionOnly;
      try { localStorage.setItem(SESSION_ONLY_KEY, String(sessionOnly)); } catch {}
      if (sessionOnly) {
        // Stop persisting and wipe anything already on disk.
        try { localStorage.removeItem(HISTORY_KEY); } catch {}
        try { localStorage.removeItem(DOWNLOADS_KEY); } catch {}
      } else {
        // Persistence is back on: write the current in-memory lists.
        saveBrowsingHistory();
        saveDownloads();
      }
    }

    const autoCloak = Boolean(autoCloakCheckbox?.checked);
    cloakSettings = {
      title: cloakTitleInput.value.trim().slice(0, 64) || "Nightshift",
      icon: cloakIconInput.value.trim(),
      redirect: cloakRedirect,
      autoCloak,
    };
    try { localStorage.setItem("nightshift-cloak-settings", JSON.stringify(cloakSettings)); } catch {}
    if (["about:blank", "blob"].includes(favoriteCloakModeSelect.value)) favoriteCloakMode = favoriteCloakModeSelect.value;
    try { localStorage.setItem("nightshift-favorite-cloak-mode", favoriteCloakMode); } catch {}
    if (["none", "about:blank", "blob"].includes(cloakModeSelect.value)) cloakMode = cloakModeSelect.value;
    try { localStorage.setItem("nightshift-cloak-mode", cloakMode); } catch {}
    searchSettings = { engine, endpoint };
    try { localStorage.setItem("nightshift-search-settings", JSON.stringify(searchSettings)); } catch {}
    updateSearchPlaceholder();
    renderShortcuts();
    closeSettings();
    notify("Settings saved.");
    if (syncXhrChanged) notify("Settings saved. Reload Nightshift to apply sync XHR support.");
    if (transportChanged && controllerPromise) {
      void useTransport(newTransport).catch(error => {
        console.error(error);
        notify("Settings saved. Reload Nightshift to apply the new transport.");
      });
    }
    // A stats script that already ran can only be stopped by reloading.
    if (!analyticsCheckbox.disabled && window.NightShiftAnalytics.set(analyticsCheckbox.checked)) location.reload();
  });
  function openCloaked(mode, settings = cloakSettings) {
    if (mode === "none") { notify("Choose a cloaking method first."); return; }
    const title = settings.title.trim().slice(0, 64) || "Nightshift";
    const icon = settings.icon.trim();
    const redirectUrl = normalizeCloakRedirect(settings.redirect);
    if (!redirectUrl) {
      notify("Set a valid http or https original tab page in Settings.");
      return;
    }
    const iconUrl = getCloakIconUrl(icon);
    if (iconUrl === null) {
      notify("Enter a valid http, https, or image data URL for the icon.");
      if (!settingsDialog.hidden) cloakIconInput.focus();
      return;
    }
    const appUrl = `${location.origin}${location.pathname}${location.search}${location.hash}`;
    const escapeHtml = value => value.replaceAll("&", "&amp;").replaceAll("\"", "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const safeUrl = escapeHtml(appUrl);
    const safeTitle = escapeHtml(title);
    const iconTag = iconUrl ? `<link rel="icon" href="${escapeHtml(iconUrl)}">` : "";
    const wrapper = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title>${iconTag}<style>*{box-sizing:border-box}html,body,iframe{width:100%;height:100%;margin:0;border:0;overflow:hidden;background:#101110}iframe{display:block}</style></head><body><iframe src="${safeUrl}" title="${safeTitle}"></iframe></body></html>`;
    let popup;
    if (mode === "about:blank") {
      popup = window.open("about:blank", "_blank");
      if (popup) {
        const doc = popup.document;
        doc.title = title;
        doc.documentElement.style.cssText = "width:100%;height:100%;margin:0;overflow:hidden;background:#101110";
        doc.body.style.cssText = "width:100%;height:100%;margin:0;overflow:hidden;background:#101110";
        if (iconUrl) {
          const iconLink = doc.createElement("link");
          iconLink.rel = "icon";
          iconLink.href = iconUrl;
          doc.head.append(iconLink);
        }
        const frame = doc.createElement("iframe");
        frame.src = appUrl;
        frame.title = title;
        frame.allowFullscreen = true;
        frame.style.cssText = "display:block;width:100%;height:100%;border:0";
        doc.body.append(frame);
      }
    } else if (mode === "blob") {
      const blobUrl = URL.createObjectURL(new Blob([wrapper], { type: "text/html" }));
      popup = window.open(blobUrl, "_blank");
      if (popup) setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      else URL.revokeObjectURL(blobUrl);
    }
    if (!popup) notify("The browser blocked the new tab. Allow pop-ups for Nightshift and try again.");
    else {
      notify("Opened Nightshift in a cloaked tab.");
      location.assign(redirectUrl);
    }
  }
  document.querySelector("#open-cloaked").addEventListener("click", () => {
    // Launch with the live form values without overwriting the saved cloak
    // settings in memory (which would drop autoCloak until the next reload).
    openCloaked(cloakModeSelect.value, {
      title: cloakTitleInput.value,
      icon: cloakIconInput.value,
      redirect: cloakRedirectInput.value,
    });
  });
  cloakTabButton.addEventListener("click", () => openCloaked(favoriteCloakMode));
  function enterFullscreenMode() {
    const current = activeTab();
    if (!current?.url || isInternalUrl(current.url)) return;
    const applyFullscreen = () => {
      const active = activeTab();
      if (!active || active.id !== current.id || isInternalUrl(active.url)) {
        if (document.fullscreenElement === browserShell && typeof document.exitFullscreen === "function") {
          Promise.resolve(document.exitFullscreen()).catch(() => {});
        }
        nativeFullscreenMode = false;
        return;
      }
      fullscreenMode = true;
      document.documentElement.classList.add("fullscreen-mode");
      fullscreenExitButton.hidden = false;
      fullscreenButton.setAttribute("aria-pressed", "true");
      fullscreenButton.title = "Exit fullscreen";
      fullscreenButton.setAttribute("aria-label", "Exit fullscreen");
    };
    if (typeof browserShell.requestFullscreen === "function" && !document.fullscreenElement) {
      nativeFullscreenMode = true;
      try {
        Promise.resolve(browserShell.requestFullscreen({ navigationUI: "hide" })).then(applyFullscreen).catch(() => {
          nativeFullscreenMode = false;
          applyFullscreen();
        });
      } catch {
        nativeFullscreenMode = false;
        applyFullscreen();
      }
    } else {
      applyFullscreen();
    }
  }

  function exitFullscreenMode() {
    fullscreenMode = false;
    nativeFullscreenMode = false;
    document.documentElement.classList.remove("fullscreen-mode");
    fullscreenExitButton.hidden = true;
    fullscreenButton.setAttribute("aria-pressed", "false");
    fullscreenButton.title = "Enter fullscreen";
    fullscreenButton.setAttribute("aria-label", "Enter fullscreen");
    if (document.fullscreenElement === browserShell && typeof document.exitFullscreen === "function") {
      Promise.resolve(document.exitFullscreen()).catch(() => {});
    }
  }

  fullscreenButton.addEventListener("click", () => fullscreenMode ? exitFullscreenMode() : enterFullscreenMode());
  fullscreenExitButton.addEventListener("click", exitFullscreenMode);
  document.addEventListener("fullscreenchange", () => {
    if (nativeFullscreenMode && document.fullscreenElement !== browserShell) exitFullscreenMode();
  });
  browserTabButton.addEventListener("click", () => {
    const current = activeTab();
    if (!current || !current.url) {
      heroAddress.focus();
    } else {
      address.focus();
      address.select();
    }
  });
  // Find on page: highlight matches inside the active proxied frame with the
  // CSS Custom Highlight API. Proxied frames are same-origin, so we can reach
  // their document; where the API is unavailable the bar simply stays closed
  // and the browser's own find handles the page.
  const findBar = document.querySelector("#find-bar");
  const findInput = document.querySelector("#find-input");
  const findCount = document.querySelector("#find-count");
  let findRanges = [];
  let findIndex = 0;
  let findDoc = null;

  function findableFrame() {
    const tab = activeTab();
    if (!tab || !tab.url || isInternalUrl(tab.url)) return null;
    try {
      const doc = tab.frame.contentDocument;
      const win = tab.frame.contentWindow;
      if (doc && doc.body && win && win.CSS?.highlights && win.Highlight && win.Range) return { doc, win };
    } catch {}
    return null;
  }

  function clearFindHighlights() {
    try {
      const highlights = findDoc?.defaultView?.CSS?.highlights;
      highlights?.delete("nightshift-find");
      highlights?.delete("nightshift-find-current");
    } catch {}
    findRanges = [];
    findIndex = 0;
  }

  function ensureFindStyle(doc) {
    if (doc.getElementById("nightshift-find-style")) return;
    const style = doc.createElement("style");
    style.id = "nightshift-find-style";
    style.textContent = "::highlight(nightshift-find){background:#f6d435;color:#101110}::highlight(nightshift-find-current){background:#ff7a1a;color:#101110}";
    (doc.head || doc.documentElement).append(style);
  }

  function focusFindMatch(index) {
    const target = findableFrame();
    if (!target || !findRanges.length) { findCount.textContent = "0/0"; return; }
    findIndex = (index + findRanges.length) % findRanges.length;
    const range = findRanges[findIndex];
    try { target.win.CSS.highlights.set("nightshift-find-current", new target.win.Highlight(range)); } catch {}
    try { range.startContainer.parentElement?.scrollIntoView({ block: "center", inline: "nearest" }); } catch {}
    findCount.textContent = `${findIndex + 1}/${findRanges.length}`;
  }

  function runFind() {
    const target = findableFrame();
    clearFindHighlights();
    if (!target) { findCount.textContent = "0/0"; return; }
    findDoc = target.doc;
    const { doc, win } = target;
    const query = findInput.value;
    if (!query) { findCount.textContent = "0/0"; return; }
    ensureFindStyle(doc);
    const needle = query.toLowerCase();
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || parent.closest("script,style,noscript,template")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const ranges = [];
    let node;
    while ((node = walker.nextNode()) && ranges.length < 5000) {
      const text = node.nodeValue.toLowerCase();
      let from = text.indexOf(needle);
      while (from !== -1 && ranges.length < 5000) {
        const range = doc.createRange();
        range.setStart(node, from);
        range.setEnd(node, from + needle.length);
        ranges.push(range);
        from = text.indexOf(needle, from + needle.length);
      }
    }
    findRanges = ranges;
    findIndex = 0;
    if (!ranges.length) { findCount.textContent = "0/0"; return; }
    try { win.CSS.highlights.set("nightshift-find", new win.Highlight(...ranges)); } catch {}
    focusFindMatch(0);
  }

  function openFind() {
    if (!findableFrame()) return false;
    findBar.hidden = false;
    findInput.focus();
    findInput.select();
    if (findInput.value) runFind();
    return true;
  }

  function closeFind() {
    if (findBar) findBar.hidden = true;
    clearFindHighlights();
    findDoc = null;
  }

  findInput.addEventListener("input", runFind);
  findInput.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); focusFindMatch(findIndex + (event.shiftKey ? -1 : 1)); }
    else if (event.key === "Escape") { event.preventDefault(); closeFind(); }
  });
  document.querySelector("#find-next").addEventListener("click", () => focusFindMatch(findIndex + 1));
  document.querySelector("#find-prev").addEventListener("click", () => focusFindMatch(findIndex - 1));
  document.querySelector("#find-close").addEventListener("click", closeFind);

  function handleKeyboardShortcuts(event) {
    if (privacySettings.panicKey && event.key === privacySettings.panicKey) {
      const el = document.activeElement;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (!(typing && event.key.length === 1)) { event.preventDefault(); triggerPanic(); return; }
    }
    if (!quickSwitcher.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeQuickSwitcher();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (quickSwitcherMatches.length) {
          const direction = event.key === "ArrowDown" ? 1 : -1;
          quickSwitcherIndex = (quickSwitcherIndex + direction + quickSwitcherMatches.length) % quickSwitcherMatches.length;
          renderQuickSwitcherResults();
        }
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        const selected = quickSwitcherMatches[quickSwitcherIndex];
        if (selected) selectQuickSwitcherItem(selected);
        return;
      }
    }
    if (fullscreenMode && event.key === "Escape") {
      event.preventDefault();
      exitFullscreenMode();
      return;
    }
    if (event.key === "Escape" && !settingsDialog.hidden) navigate(INTERNAL_NEW_TAB);
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (modifier && key === "k") { event.preventDefault(); openQuickSwitcher(); }
    if (modifier && key === "l") { event.preventDefault(); address.focus(); address.select(); }
    if (modifier && event.shiftKey && key === "t") { event.preventDefault(); createTab(); }
    if (modifier && !event.shiftKey && key === "w") { event.preventDefault(); if (tabs.length > 1) closeTab(activeId); else navigate(INTERNAL_NEW_TAB); }
    if (modifier && key === "d") { event.preventDefault(); bookmarkButton.click(); }
    if (modifier && !event.shiftKey && key === "f") { if (openFind()) event.preventDefault(); return; }
    if (modifier && event.shiftKey && key === "delete") { event.preventDefault(); quickClear(); return; }
    if (modifier && key === ",") { event.preventDefault(); navigate(INTERNAL_SETTINGS); }
    if (modifier && key === "h") { event.preventDefault(); navigate("nightshift://history"); }
    if (modifier && event.shiftKey && key === "b") { event.preventDefault(); navigate("nightshift://bookmarks"); }
    if (modifier && event.key === "Tab") { event.preventDefault(); activateRelativeTab(event.shiftKey ? -1 : 1); }
    if (modifier && /^[1-9]$/.test(event.key)) { event.preventDefault(); activateNumberedTab(Number(event.key)); }
    if (event.altKey && event.key === "ArrowLeft") { event.preventDefault(); goHistory(-1); }
    if (event.altKey && event.key === "ArrowRight") { event.preventDefault(); goHistory(1); }
  }

  document.addEventListener("keydown", handleKeyboardShortcuts);

  function checkMobileDevice() {
    const ua = navigator.userAgent || "";
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const hasTouch = (navigator.maxTouchPoints > 0) || ("ontouchstart" in window);
    const isSmallScreen = window.matchMedia("(max-width: 768px)").matches;
    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    return isMobileUA || (hasTouch && isCoarse) || isSmallScreen;
  }

  function updateDeviceClass() {
    const isMobile = checkMobileDevice();
    document.documentElement.classList.toggle("is-mobile", isMobile);
    const ua = navigator.userAgent || "";
    const isPhoneOrTablet = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    document.documentElement.classList.toggle("is-mobile-device", isPhoneOrTablet);
  }

  updateDeviceClass();
  window.addEventListener("resize", updateDeviceClass, { passive: true });
  window.addEventListener("orientationchange", updateDeviceClass, { passive: true });

  function updateClock() {
    document.querySelector("#clock").textContent = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  }
  updateClock();
  updateSearchPlaceholder();
  setInterval(updateClock, 60_000);

  function checkAutoCloak() {
    if (window.self !== window.top) return;
    const params = new URLSearchParams(location.search);
    if (params.has("nocloak") || params.has("cloaked")) return;
    if (!cloakSettings.autoCloak) return;
    // Cloaking opens a new tab, which would lose a connect link or the prompt.
    if (window.NightShiftWisp.pending || !window.NightShiftWisp.current()) return;
    if (sessionStorage.getItem("nightshift-autocloak-attempted")) return;
    sessionStorage.setItem("nightshift-autocloak-attempted", "1");
    openCloaked(favoriteCloakMode);
  }

  // Shown on the new tab page only, so it never covers a website.
  const updateNotice = document.querySelector("#update-notice");
  updateNotice.querySelector("a").addEventListener("click", event => {
    event.preventDefault();
    navigate("nightshift://about");
  });
  document.querySelector("#update-dismiss").addEventListener("click", () => {
    window.NightShiftUpdates.dismiss();
    updateNotice.hidden = true;
  });
  window.NightShiftUpdates.ready.then(() => {
    updateNotice.hidden = !window.NightShiftUpdates.status().important;
    if (internalPage.dataset.renderedPage === "about") renderInternalPage("about");
  });

  loadEnabledPlugins();
  easterEggs?.startSky(notify);
  createTab(INTERNAL_NEW_TAB);
  checkAutoCloak();
})();
