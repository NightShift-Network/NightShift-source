import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

// Optional password gate. Disabled unless AUTH_PASSWORD_HASH (preferred) or
// AUTH_PASSWORD (handy for local `npm start`) is set. Sessions are a signed,
// expiring HttpOnly cookie; nothing is stored server-side.

const COOKIE = "ns_auth";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const PUBLIC_PREFIXES = ["/fonts/", "/images/"];
const PUBLIC_FILES = new Set(["/fonts.css"]);

// Shown to signed-out visitors in place of whatever page they asked for, styled
// after their browser. Order matters: Edge's user agent also names Chrome and
// Safari, and Chrome's also names Safari.
const decoy = file => fileURLToPath(new URL(`./public/${file}`, import.meta.url));
const DECOY_PAGES = [
  [/Edg(e|A|iOS)?\//, decoy("blocked-edge.html")],
  [/(Firefox|FxiOS)\//, decoy("blocked-firefox.html")],
  [/(Chrome|Chromium|CriOS)\//, decoy("blocked.html")],
  [/Version\/[\d.]+.*Safari\//, decoy("blocked-safari.html")],
];
const DEFAULT_DECOY = decoy("blocked.html");
const decoyFor = userAgent => DECOY_PAGES.find(([pattern]) => pattern.test(userAgent || ""))?.[1] || DEFAULT_DECOY;

const scryptParams = { N: 16384, r: 8, p: 1 };

// Hash format: scrypt.<saltHex>.<hashHex> (no "$", safe in env files/compose).
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, scryptParams);
  return `scrypt.${salt.toString("hex")}.${hash.toString("hex")}`;
}

function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split(".");
  if (scheme !== "scrypt" || !/^[0-9a-f]+$/i.test(saltHex || "") || !/^[0-9a-f]+$/i.test(hashHex || "")) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length, scryptParams);
  return crypto.timingSafeEqual(actual, expected);
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) out[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return out;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

// Only same-site relative paths may be used as a post-login destination.
function safeNext(value) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !/[\r\n]/.test(next) && !next.startsWith("/login") && !next.startsWith("/logout") ? next : "/";
}

function loginPage({ next, error }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#101110">
<meta name="robots" content="noindex">
<title>Sign in | Nightshift</title>
<link rel="icon" type="image/png" href="/images/nightshift.png">
<link rel="stylesheet" href="/fonts.css">
<style>
:root{color-scheme:dark;--lime:#b9f37c;--font:'DM Sans',sans-serif;--mono:'DM Mono',monospace}
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{display:grid;place-items:center;background:radial-gradient(ellipse at 50% 30%,#1b201b 0,#101110 62%);color:#e9ece6;font:14px var(--font)}
form{width:min(360px,calc(100% - 36px));display:flex;flex-direction:column;gap:12px}
h1{margin:0 0 4px;font-size:26px;font-weight:600;letter-spacing:-.03em}
p{margin:0 0 10px;color:#949a91;line-height:1.6}
input{height:44px;padding:0 14px;border:1px solid #292d28;border-radius:8px;background:#161815;color:#e9ece6;font:14px var(--font)}
input:focus{outline:none;border-color:var(--lime)}
button{height:44px;border:0;border-radius:8px;background:var(--lime);color:#1a2114;font:600 13px var(--font);cursor:pointer}
button:hover{background:#cbffa0}
.error{color:#ff9b8f;font:12px var(--mono)}
</style>
</head>
<body>
<form method="post" action="/login">
<h1>Nightshift</h1>
<p>This instance is password protected.</p>
${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ""}
<input type="hidden" name="next" value="${escapeHtml(next)}">
<input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required maxlength="1024">
<button type="submit">Unlock</button>
</form>
</body>
</html>`;
}

export function createAuth(env = process.env) {
  let passwordHash = (env.AUTH_PASSWORD_HASH || "").trim();
  const plaintext = env.AUTH_PASSWORD || "";
  if (!passwordHash && plaintext) passwordHash = hashPassword(plaintext);
  if (!passwordHash) return { enabled: false };

  const showDecoy = /^(on|1|true|yes)$/i.test((env.AUTH_BLOCKED_PAGE || "").trim());
  const secret = env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  const sign = value => crypto.createHmac("sha256", secret).update(value).digest("hex");
  const failures = new Map(); // ip -> { count, until }

  const makeToken = () => {
    const expires = String(Date.now() + SESSION_MS);
    return `${expires}.${sign(expires)}`;
  };
  const validToken = token => {
    const [expires, signature] = String(token || "").split(".");
    if (!/^\d+$/.test(expires || "") || !signature || Number(expires) < Date.now()) return false;
    const expected = Buffer.from(sign(expires));
    const given = Buffer.from(signature);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  };
  const isAuthed = req => validToken(parseCookies(req.headers.cookie)[COOKIE]);

  // nginx appends the real client address as the last X-Forwarded-For entry.
  const clientIp = req => {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean);
    return forwarded.at(-1) || req.socket.remoteAddress || "unknown";
  };
  const isSecure = req => req.headers["x-forwarded-proto"] === "https" || Boolean(req.socket.encrypted);
  const cookie = (req, value, maxAgeSeconds) =>
    `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${isSecure(req) ? "; Secure" : ""}`;

  const readForm = (req, limit = 4096) => new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > limit) { reject(new Error("too large")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(new URLSearchParams(Buffer.concat(chunks).toString("utf8"))));
    req.on("error", reject);
  });

  const sendLogin = (res, status, next, error) => {
    res.status(status).set({ "Cache-Control": "no-store", "X-Frame-Options": "DENY" }).type("html").send(loginPage({ next, error }));
  };

  const handle = async (req, res, next) => {
    const pathname = req.path;
    if (pathname === "/login" && req.method === "GET") {
      if (isAuthed(req)) return res.redirect(safeNext(req.query.next));
      return sendLogin(res, 200, safeNext(req.query.next));
    }
    if (pathname === "/login" && req.method === "POST") {
      const ip = clientIp(req);
      const record = failures.get(ip);
      let form;
      try { form = await readForm(req); } catch { return res.status(400).end(); }
      const target = safeNext(form.get("next"));
      const origin = req.headers.origin;
      let originHost = "";
      try { originHost = origin && origin !== "null" ? new URL(origin).host : ""; } catch { return res.status(403).end(); }
      if (originHost && originHost !== req.headers.host) return res.status(403).end();
      if (record && record.until > Date.now()) {
        res.set("Retry-After", String(Math.ceil((record.until - Date.now()) / 1000)));
        return sendLogin(res, 429, target, "Too many attempts. Try again later.");
      }
      const password = form.get("password") || "";
      if (password.length <= 1024 && verifyPassword(password, passwordHash)) {
        failures.delete(ip);
        res.set({ "Set-Cookie": cookie(req, makeToken(), SESSION_MS / 1000), "Cache-Control": "no-store" });
        return res.redirect(303, target);
      }
      const count = (record?.count || 0) + 1;
      if (failures.size > 10000) failures.clear();
      failures.set(ip, count >= MAX_FAILURES ? { count: 0, until: Date.now() + LOCKOUT_MS } : { count, until: 0 });
      return sendLogin(res, 401, target, "Incorrect password.");
    }
    if (pathname === "/logout" && req.method === "POST") {
      res.set({ "Set-Cookie": cookie(req, "", 0), "Cache-Control": "no-store" });
      return res.redirect(303, "/");
    }
    if (pathname === "/api/auth" && req.method === "GET") {
      res.set("Cache-Control", "no-store");
      return res.json({ enabled: true, authenticated: isAuthed(req) });
    }
    if (isAuthed(req) || PUBLIC_FILES.has(pathname) || PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix))) return next();
    const dest = req.headers["sec-fetch-dest"];
    const navigation = dest ? dest === "document" || dest === "iframe" : /text\/html/.test(req.headers.accept || "");
    if (req.method === "GET" && navigation) {
      if (!showDecoy) return res.redirect(`/login?next=${encodeURIComponent(safeNext(req.originalUrl))}`);
      // Served in place (no redirect) so the address stays put; the page links to /login.
      return res.status(403).sendFile(decoyFor(req.headers["user-agent"]), { cacheControl: false, etag: false, lastModified: false, headers: { "Cache-Control": "no-store" } });
    }
    res.status(401).set("Cache-Control", "no-store").json({ error: "Authentication required" });
  };

  // Express 4 does not catch rejected promises; never let one crash the server.
  const middleware = (req, res, next) => handle(req, res, next).catch(error => {
    console.error("auth error:", error.message);
    if (!res.headersSent) res.status(500).end();
  });

  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of failures) if (record.until && record.until <= now) failures.delete(ip);
  }, LOCKOUT_MS).unref();

  return { enabled: true, middleware, upgradeAllowed: req => isAuthed(req) };
}
