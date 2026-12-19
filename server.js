import http from "node:http";
import path from "node:path";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import express from "express";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";
import { createAuth } from "./auth.js";
import { parseTorSocks, torRoutingRequested, createOnionDnsMethod, createOnionTCPSocketClass } from "./onion.js";

const require = createRequire(import.meta.url);
const packageDist = (name) => path.dirname(require.resolve(name));
const app = express();
const pluginsPath = path.resolve(process.env.NIGHTSHIFT_PLUGINS_DIR || path.join(process.cwd(), "..", "NightShift-data", "plugins"));

app.use((req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  next();
});

const auth = createAuth();
if (auth.enabled) {
  app.use(auth.middleware);
  console.log("Password protection is enabled.");
} else {
  app.get("/api/auth", (req, res) => res.json({ enabled: false, authenticated: true }));
}

app.use("/scram", express.static(scramjetPath));
app.use("/controller", express.static(packageDist("@mercuryworkshop/scramjet-controller")));
app.use("/epoxy", express.static(packageDist("@mercuryworkshop/epoxy-transport")));
app.use("/libcurl", express.static(packageDist("@mercuryworkshop/libcurl-transport")));
app.get("/api/plugins", async (req, res) => {
  try {
    const stores = await fs.readdir(pluginsPath, { withFileTypes: true });
    const plugins = [];
    for (const store of stores.filter(entry => entry.isDirectory())) {
      const storeDirectory = path.join(pluginsPath, store.name);
      let pluginDirectories;
      try {
        const storeManifest = JSON.parse(await fs.readFile(path.join(storeDirectory, "plugin.json"), "utf8"));
        if (Array.isArray(storeManifest.plugins)) {
          // A store manifest is an explicit index: each listed folder contains
          // the actual plugin.json and its assets.
          pluginDirectories = storeManifest.plugins.filter(folder =>
            typeof folder === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(folder)
          );
        }
      } catch {}
      if (!pluginDirectories) {
        // Keep existing stores working while they migrate to an explicit index.
        pluginDirectories = [""];
        try {
          const children = await fs.readdir(storeDirectory, { withFileTypes: true });
          pluginDirectories.push(...children.filter(entry => entry.isDirectory() && !entry.name.startsWith(".")).map(entry => entry.name));
        } catch {}
      }
      for (const relativeDirectory of pluginDirectories) {
        try {
          const directory = path.join(storeDirectory, relativeDirectory);
          const manifest = JSON.parse(await fs.readFile(path.join(directory, "plugin.json"), "utf8"));
          if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(manifest.id || "") || typeof manifest.name !== "string") continue;
          const basePath = [store.name, relativeDirectory].filter(Boolean);
          const assetUrl = file => {
            if (typeof file !== "string" || !/^[A-Za-z0-9._/-]+$/.test(file) || file.startsWith("/") || file.split("/").some(part => !part || part === "." || part === "..")) return null;
            return `/plugins/${[...basePath, ...file.split("/")].map(encodeURIComponent).join("/")}`;
          };
          plugins.push({
            id: manifest.id,
            name: manifest.name.slice(0, 100),
            description: typeof manifest.description === "string" ? manifest.description.slice(0, 300) : "",
            version: typeof manifest.version === "string" ? manifest.version.slice(0, 40) : "",
            hasSettings: manifest.settings === true,
            script: assetUrl(manifest.script),
            styles: Array.isArray(manifest.styles) ? manifest.styles.map(assetUrl).filter(Boolean) : [],
          });
        } catch {}
      }
    }
    res.setHeader("Cache-Control", "no-store");
    res.json(plugins);
  } catch (error) {
    if (error.code === "ENOENT") return res.json([]);
    res.status(500).json({ error: "Could not read installed plugins" });
  }
});
app.use("/plugins", express.static(pluginsPath, { dotfiles: "deny", index: false }));

// Search completions for the search-suggestions plugin. The server asks
// DuckDuckGo because its suggestion service does not allow cross-origin reads.
// POST keeps what people type out of reverse-proxy access logs.
app.post("/api/suggest", express.json({ limit: "2kb" }), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const query = typeof req.body?.q === "string" ? req.body.q.trimStart() : "";
  if (!query || query.length > 200) return res.json({ suggestions: [] });
  try {
    const response = await fetch(`https://duckduckgo.com/ac/?type=list&q=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error(`Suggestion service returned ${response.status}`);
    const list = (await response.json())?.[1];
    res.json({ suggestions: Array.isArray(list) ? list.filter(item => typeof item === "string").slice(0, 8) : [] });
  } catch {
    res.json({ suggestions: [] });
  }
});
app.use(express.static("public"));

// Unmatched routes: serve the styled 404 page to browsers and a plain 404 to
// asset and API-like requests so missing scripts fail like scripts.
app.use((req, res) => {
  res.status(404);
  if (req.accepts("html")) {
    res.sendFile(path.join(process.cwd(), "public", "404.html"));
    return;
  }
  if (req.accepts("json")) {
    res.json({ error: "Not found" });
    return;
  }
  res.type("txt").send("Not found");
});

// Opt-in onion-only Tor routing. When TOR_SOCKS is set, *.onion destinations
// are dialled through Tor's SOCKS proxy (default 127.0.0.1:9050) and every
// other host keeps the normal direct path; see onion.js.
const torSocks = parseTorSocks(process.env.TOR_SOCKS);
if (!torSocks && torRoutingRequested(process.env.TOR_SOCKS)) {
  // Onion routing was requested but the endpoint is malformed. Fail closed and
  // loud rather than starting with .onion silently unrouted.
  console.error(`Invalid TOR_SOCKS value ${JSON.stringify(process.env.TOR_SOCKS)}. Expected HOST:PORT, a bare host, or a keyword like "on"/"off".`);
  process.exit(1);
}
const connOptions = torSocks ? { TCPSocket: createOnionTCPSocketClass(torSocks) } : {};

const server = http.createServer(app);
server.on("upgrade", (req, socket, head) => {
  const pathname = new URL(req.url || "/", "http://localhost").pathname;
  if (pathname !== "/wisp/") {
    socket.destroy();
    return;
  }
  if (auth.enabled && !auth.upgradeAllowed(req)) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
    socket.destroy();
    return;
  }
  wisp.routeRequest(req, socket, head, { ...connOptions });
});

// Destination connections use public DNS so local resolver issues and
// filtering cannot break sites, prefer IPv4 answers for reachability, and
// cache lookups longer.
const wispDnsServers = (process.env.WISP_DNS_SERVERS || "1.1.1.1,1.0.0.1")
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);
if (torSocks) {
  // A custom resolver lets .onion names skip DNS (which would otherwise fail
  // the stream before the SOCKS socket runs) while preserving IPv4-first
  // resolution over the configured servers for every other host.
  wisp.options.dns_method = createOnionDnsMethod(wispDnsServers);
  console.log(`Onion routing enabled via Tor SOCKS at ${torSocks.host}:${torSocks.port}`);
} else {
  wisp.options.dns_method = "resolve";
  if (wispDnsServers.length > 0) wisp.options.dns_servers = wispDnsServers;
  wisp.options.dns_result_order = "ipv4first";
}
wisp.options.dns_ttl = 3600;

const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Nightshift is ready at http://localhost:${port}`));
