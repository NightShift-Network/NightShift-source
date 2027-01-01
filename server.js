import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import express from "express";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";
import { createAuth } from "./auth.js";
import { listPlugins } from "./plugins.js";
import { createDns } from "./dns.js";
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
    const plugins = await listPlugins(pluginsPath);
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
if (/^(off|false|no|0)$/i.test(process.env.NIGHTSHIFT_ANALYTICS?.trim())) {
  const script = `window.NIGHTSHIFT_ANALYTICS = false;\n${readFileSync("public/analytics.js", "utf8")}`;
  app.get("/analytics.js", (req, res) => res.type("js").set("Cache-Control", "no-cache").send(script));
}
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

// Destination names are looked up with encrypted DNS, so local resolver issues
// and filtering cannot break sites and the network cannot read the lookups.
// See dns.js.
const dns = createDns(process.env.WISP_DNS_SERVERS, {
  onChange: text => console.error(text || "Encrypted DNS is working again."),
});
void dns.lookup("example.com").catch(() => {}); // reports a blocked network right away
wisp.options.dns_method = dns.lookup;
if (torSocks) {
  // .onion names must skip DNS, which would otherwise fail the stream before
  // the SOCKS socket runs.
  wisp.options.dns_method = createOnionDnsMethod(dns.lookup);
  console.log(`Onion routing enabled via Tor SOCKS at ${torSocks.host}:${torSocks.port}`);
}
wisp.options.dns_ttl = 60; // wisp-js remembers failed lookups this long too

const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Nightshift is ready at http://localhost:${port}`));
