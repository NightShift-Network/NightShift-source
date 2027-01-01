# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Read AGENTS.md first

`AGENTS.md` is the authoritative contributor guide and is intentionally detailed. It covers UI feature contracts, the `nightshift://` internal pages, the service-worker bypass rules, the plugin manifest contract, external-asset policy, and the publish workflow with its failure recovery. Treat the items below as the quick map; defer to `AGENTS.md` when making changes that touch those areas, and keep its invariants in sync with `README.md`.

## Commands

- `npm install` — install dependencies.
- `npm start` — run the server on port 3000 (`PORT=8080 npm start` to change). Open `http://localhost:3000`.
- `npm run build:proxy -- /path/to/output` — generate the minified/obfuscated distribution into a **separate** output dir (the script refuses to write into the source root).
- Publishing is automatic: every push to `main` runs `.github/workflows/publish-proxy.yml`, which builds and pushes the distributions to `NightShift-Network/NightShift-proxy`, `NightShift-Network/NightShift-static` and `NightShift-Network/nightshift-network.github.io` (the hosted copy) using the `PROXY_REPO_TOKEN` repository secret. It can also be run by hand from the Actions tab.
- `./publish.sh` — check for a clean `main` and push it (the workflow then publishes). `./publish.sh --local` / `npm run publish:proxy` — publish from this machine instead (requires `PROXY_REPO_TOKEN` in the environment or an ignored `.env`).
- `docker compose up --build` — run containerized; binds `127.0.0.1:${NIGHTSHIFT_PORT:-3005}` and mounts `../NightShift-data/plugins` read-only.
- `npm run build:static -- /path/to/output --plugins /path/to/official-plugins` — generate the static edition (see Static Edition in `AGENTS.md`).
- `npm test` — run `tests/` with Node's test runner. There is no lint; also verify UI changes in the browser.
- `node --test tests/dns.test.js` — run one test file; add `--test-name-pattern "text"` for one test.
- `npm install --no-save --package-lock=false clean-css@5 html-minifier-terser@7 javascript-obfuscator@4` — transformation tools needed by both builds and `tests/build-static.test.js`. Run it again after `npm install`, which removes them.

## Architecture

NightShift is a self-hosted web proxy ("browser after dark") built on MercuryWorkshop's Scramjet + Wisp stack. The whole app is one small Express server plus a static frontend; there is no build step for local development — `public/` is served verbatim.

**Server (`server.js`, ES modules).** A single file that:
- Static-serves the Scramjet runtime, controller, and the Epoxy/libcurl transports straight out of `node_modules` (`/scram`, `/controller`, `/epoxy`, `/libcurl`), plus `public/`.
- Handles the `/wisp/` WebSocket upgrade via `wisp-js` — this is the actual proxy transport. All destination traffic exits from the NightShift host. Only `/wisp/` upgrades are accepted; everything else is destroyed.
- Serves `GET /api/plugins` by scanning the plugins directory (`NIGHTSHIFT_PLUGINS_DIR`, default sibling `../NightShift-data/plugins`), and static-serves `/plugins`. Plugin discovery, manifest validation, and asset-URL sanitization live in `plugins.js`, which the static build also uses.
- Sets `Cross-Origin-Opener-Policy: same-origin` but **deliberately omits COEP** — `require-corp`/`credentialless` breaks the interactive-entertainment iframes. Don't reintroduce COEP (server, proxy, or Nginx).
- Installs the optional password gate from `auth.js` as the first middleware (see Password protection below).
- Looks up destination names with DNS over HTTPS (`dns.js`, kept identical to `src/dns.js` in ez2wisp; IPv4-first, 60 s TTL, no automatic fallback to unencrypted DNS). `WISP_DNS_SERVERS` overrides the servers; plain IP addresses select regular DNS. Note: do **not** enable a per-host stream limit — the upstream wisp-js implementation crashes the server.
- Answers `POST /api/suggest` (search suggestions for a store plugin, via DuckDuckGo). Never log the queries.
- Routes only `.onion` destinations through Tor when `TOR_SOCKS` is set (`onion.js`). These fail closed: they never reach DNS or a direct connection. An invalid `TOR_SOCKS` stops startup.

New top-level server modules must also be added to the `COPY` line in `Dockerfile`, and new environment variables to `compose.yaml`; otherwise only Docker installs break.

**Frontend (`public/`).** Plain, dependency-light files:
- `index.html` + `style.css` + `app.js` (~2400 lines) — the proxy UI: sidebar Browser/Play/Cloak sections, multi-tab browsing, address bar, bookmarks, history, downloads, find-in-page, quick switcher, settings, diagnostics, and plugins. State persists in `localStorage` (bookmarks, history capped at 500, downloads capped at 200, per-site transport prefs under `nightshift-site-transports`, plugin enable/disable, privacy/session-only, settings). `app.js` decodes the proxied frame's real destination out of its Scramjet URL to drive tab history/titles and in-frame Back/Forward.
- `wisp-config.js` + `wisp-connect.js` — choose the Wisp server. They do nothing extra unless the static build's `/config.js` turns static mode on.
- `analytics.js` — the only loader for Umami usage stats, which are off unless the owner opts in; honours the owner, the person and browser privacy signals. Never add a direct Umami tag.
- `updates.js` — tells people when a static copy is out of date (see Releases and the update notice). Does nothing in the server edition or on the hosted site.
- `easter-eggs.js` — hidden extras, loaded before `app.js` and by `404.html`. The pages in `SECRET_TITLES` (`nightshift://moon`, `nightshift://secrets`) are left out of every list on purpose; the rules are in `AGENTS.md`.
- `sw.js` — Scramjet service worker. Routes same-origin Scramjet requests; proxies only static cross-origin subresources (image/font/audio/video/track) from active proxied frames; passes scripts/styles/workers/API calls **direct**. This direct path is what keeps the interactive-entertainment SDK working — preserve it.
- `entertainment.html` — standalone full-page "Interactive Entertainment" catalog/player using LuminSDK in headless mode (custom UI, with a Scramjet-based browser fallback when the direct catalog fails). Independent of the main proxy UI.
- `404.html`, `fonts.css` (self-hosted DM Sans/DM Mono), `images/`, `fonts/`.

**`nightshift://` internal pages.** `app.js` holds an allowlist of app-internal routes (newtab, settings, history, downloads, bookmarks, plugins, about, privacy, diagnostics, shortcuts, help). The allowlist, the bottom navigation in `index.html`, the `nightshift://shortcuts` list, and the `keydown` handler must stay mutually in sync, except for the secret pages above.

**Password protection (`auth.js`).** Opt-in and off by default. Enabled only when `AUTH_PASSWORD_HASH` (`scrypt.<saltHex>.<hashHex>`) or, for local `npm start`, plaintext `AUTH_PASSWORD` is set; `AUTH_SESSION_SECRET` signs the 30-day `ns_auth` HttpOnly cookie. When on, every HTTP request except `/login`, `/logout`, `/api/auth`, `/fonts.css`, `/fonts/` and `/images/` needs the cookie (navigations redirect to `/login`, or get the `public/blocked.html` disguise when `AUTH_BLOCKED_PAGE=on`, set by `setup.sh --blocked-page`; others get 401) and `/wisp/` upgrades are refused without it. The page matches the visitor's browser (`blocked-edge.html`, `blocked-firefox.html`, `blocked-safari.html`, else `blocked.html`, chosen by user agent in `auth.js`); each needs its own clickable `#door` icon. Logins are rate limited per IP (last `X-Forwarded-For` entry): 5 failures lock out for 15 minutes. `setup.sh` configures it with `--password`, `--password-file FILE`, `--no-password`, `--set-password`, `--remove-password`, `--blocked-page`, `--no-blocked-page`, `--enable-blocked-page`, `--disable-blocked-page` and an interactive prompt, hashing via python3/node and saving `NIGHTSHIFT_AUTH_HASH`/`NIGHTSHIFT_AUTH_SECRET` in `.nightshift.env` (mapped in `compose.yaml`, as is `NIGHTSHIFT_BLOCKED_PAGE`). Settings shows a Log out button only when `/api/auth` reports it enabled.

**Scripts (`scripts/`).** `transform.mjs` holds the shared minify/obfuscate step. `build-static.mjs` builds the static edition. `publish-proxy.mjs` copies git-tracked files (minus the source-only files in its `SOURCE_ONLY` pattern) into an output dir, minifying HTML/CSS and obfuscating JS, and writes `SOURCE_COMMIT.txt`. `sync-proxy.mjs proxy|static|site` (`site` is the static build for the hosted copy) clones the target repository, applies the build, and pushes using a temporary git askpass helper fed from `PROXY_REPO_TOKEN` (read from the environment first, then `.env`). `.github/workflows/publish-proxy.yml` runs it on every push to `main`; the publisher excludes `.github/` from the distribution.

## Source vs. distribution

This repo (`NightShift-source`) is the readable canonical source. The published `NightShift-proxy`, `NightShift-static` and `nightshift-network.github.io` repos are **generated output** (the last one is the live site at https://nightshift-network.github.io; people fork `NightShift-static`) — obfuscated/minified to be harder for web filters to fingerprint. The Wisp backend for the static edition is a separate, hand-written repo, `NightShift-Network/ez2wisp`. Never hand-edit generated files or copy them back; make the change here and publish. Commit source changes before publishing so `SOURCE_COMMIT.txt` matches; pushing to `main` publishes, so only push work that is ready to go public.

### Sibling projects

These sit beside this folder in the maintainer's checkout. Each is its own repository with its own commits.

- `../ez2wisp` — the Wisp server people run themselves. Pushing its `main` is its release, because people run it straight from GitHub.
- `../NightShift-connect` — the setup guide at https://nightshift-network.github.io/connect/ (`NightShift-Network/connect`). Plain files, no build; pushing `main` puts it live. Its `vendor/wisp-config.js` is an exact copy of `public/wisp-config.js`: copy it again after changing that file.

**Deploy to Render buttons** are in the ez2wisp README, `static/README.md` and the guide. They read `render.yaml` from the root of each published repository (`static/render.yaml` here). Keep `autoDeployTrigger: "off"`, or every push redeploys everyone's copy. ez2wisp asks for `EZ2WISP_KEY` instead of using Render's `generateValue`, whose values can contain `/`. Keep the warnings about Render's rules next to the buttons. When a change spans repositories, push the guide last so it never links to something that is not published yet.

## Releases and the update notice

Every push to `main` republishes, but people are told about an update only when `version` in `package.json` goes up. Ask the maintainer before raising it.

- **Normal release:** `npm version minor --no-git-tag-version` (or `patch`), commit, push. Static copies then show it on the About page, and `setup.sh` tells owners of the server edition.
- **Important release** (security, or something broken for everyone): also set `importantVersion` to the new version. Every static copy older than that shows visitors a notice on the new tab page, which they can dismiss. Otherwise leave `importantVersion` alone; it must never be newer than `version`.
- README fixes and small changes need no new version.

How it works: `build-static.mjs` puts the version into `updates.js` and writes `/version.json`. Static copies fetch that file from the `NightShift-static` repository through `raw.githubusercontent.com`, at most once a day. Don't point it at the hosted site, which would show NightShift's name to the visitor's network. `report_update` in `setup.sh` reads `package.json` from `NightShift-proxy`. Both stay silent if the check fails. The server edition must never make this request from a visitor's browser. Keep the Privacy page and `static/README.md` accurate if the request changes.

## Conventions

Two-space indent across JS/JSON/HTML/CSS. Server uses ES modules. `camelCase` in JS, kebab-case for CSS classes/IDs. Keep dependencies minimal and reuse the existing `localStorage` patterns. The bookmarks bar stays hidden when the saved list is empty. Short imperative commit subjects. Secrets (notably `PROXY_REPO_TOKEN`) stay out of source — only in the GitHub Actions secret or the git-ignored `.env`.
