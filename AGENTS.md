# Repository Guidelines

## Project Structure

NightShift is a Node.js/Express proxy. `server.js` serves the app, a styled 404 page for unmatched routes, and `/wisp/` WebSocket upgrades. `public/` holds the interface and Scramjet service worker; `index.html`, `style.css`, and `app.js` make up the proxy UI, while `entertainment.html` is a separate full-page, headless LuminSDK interactive entertainment catalog and player. The main UI has full-screen sidebar sections for Browser, Play, and quick cloaking, plus `nightshift://` internal browser pages. Epoxy and libcurl are selectable transports. Frontend development uses the plain files in `public/`; `scripts/publish-proxy.mjs` transforms them for the public distribution repository.

## Development Commands

- `npm install` installs dependencies.
- `npm start` runs NightShift on port 3000; set `PORT` to change it.
- `npm run build:proxy -- /path/to/output` creates the minified and obfuscated distribution in a separate output directory.
- Pushing to `main` publishes automatically: the `Publish proxy` workflow (`.github/workflows/publish-proxy.yml`) builds and pushes the distribution to `NightShift-Network/NightShift-proxy`.
- `npm run publish:proxy` builds and pushes the distribution from the local machine.
- `./publish.sh` checks for a clean `main` on `NightShift-source` and pushes it, leaving the publish to the workflow; `./publish.sh --local` also installs dependencies and runs the full proxy publish locally.
- PM2 deployments should restart the named process after server changes: `pm2 restart nightshift`.
- VPS deployments use `setup.sh --plugins` for interactive trusted Git store installation or `setup.sh --plugin-url URL` (also accepted as `--pluin-url`) for non-interactive installation; `setup.sh --plugins list` (alias `ls`) lists installed store names and Git origins. `setup.sh --update` fast-forwards every installed store along with the source checkout. `setup.sh --remove-plugin [STORE_NAME]` removes a selected store checkout after confirmation, or shows an interactive picker when no name is supplied. Store repositories are installed in the sibling `NightShift-data/plugins/` directory so source updates do not affect them, and are mounted read-only into the container.
- `setup.sh --tor` enables onion-only routing with a bundled Tor sidecar; `setup.sh --tor-socks HOST:PORT` uses an existing Tor SOCKS proxy; `setup.sh --no-tor` disables it. `setup.sh --tor-status` reports onion-routing health (routing on/off, sidecar running, Tor bootstrap %, app→proxy reachability) and the command to fix any problem. See the Tor and Onion Support section.

No lint or automated test scripts are configured. The publish workflow and `publish.sh --local` install the frontend transformation tools before publishing.

## Style and Testing

Use two spaces in JavaScript, JSON, HTML, and CSS. Use server ES modules, `camelCase` in JavaScript, and kebab-case for CSS classes and IDs. Keep dependencies minimal and follow existing `localStorage` patterns for bookmarks, search, shortcuts, and settings. The bookmarks bar should remain hidden when the saved list is empty. No test framework is configured; document commands for tests added under `tests/`. Manually check affected UI and proxy behavior. For Interactive Entertainment changes, check search, pagination, launch/close, and dark styling in `/entertainment.html`.

## Changes and Reviews

Use short, imperative commit subjects, such as `Add persistent bookmarks`. Pull requests should summarize visible changes, config/dependency updates, checks, and screenshots for substantial UI work. Link issues when relevant.

To publish to GitHub, stage and commit changes before pushing the `main` branch:

```sh
git add -A
git commit -m "Describe the change"
git push -u origin main
```

The `src refspec main does not match any` error means there is no local commit for `main` yet. Create the initial commit first; for later pushes, use `git push` after committing.

## Security and Configuration

Keep secrets and host-specific settings out of source control; use environment variables such as `PORT`. The proxy publisher reads `PROXY_REPO_TOKEN` from the environment (the GitHub Actions repository secret in CI), falling back to the local `.env` file, which is ignored by Git. Use a token with Contents read/write access to `NightShift-proxy`. The publisher passes it to a temporary Git askpass helper and does not save it in Git configuration or the remote URL. Never commit, print, or otherwise copy the token into source files. Preserve `/wisp/` and service-worker behavior. `server.js` intentionally omits `Cross-Origin-Embedder-Policy`; `require-corp` or `credentialless` can block interactive entertainment iframes. A proxy/CDN may add COEP; Nginx `proxy_hide_header` does not override its own `add_header`. Optional `WISP_DNS_SERVERS` (comma-separated DNS IPs) tunes destination resolution; see `.env.example`. Do not enable a `stream_limit_per_host` (e.g. `WISP_STREAM_LIMIT_PER_HOST`) until the upstream wisp-js per-host limit is fixed — it iterates `connection.streams` as an array and crashes the server.

## Source and Distribution Repositories

`NightShift-source` is the canonical, readable source repository. `NightShift-proxy` receives generated files; JavaScript in `public/` is obfuscated, HTML and CSS are minified, and `SOURCE_COMMIT.txt` records the source revision. Publish only from the source checkout. Commit source changes before publishing so the generated files and recorded revision match committed source.

### Publish workflow

Publishing runs in GitHub Actions. Every push to `main` on `NightShift-source` triggers `.github/workflows/publish-proxy.yml`, which checks out the pushed commit, runs `npm ci`, installs the frontend transformation tools, and runs `npm run publish:proxy`. That clones `NightShift-proxy` temporarily, regenerates the distribution, commits it as `Publish source <commit>`, and pushes proxy `main`. Runs are serialized (`concurrency: publish-proxy`), so quick successive pushes publish in order. The workflow can also be started from the Actions tab with **Run workflow**. Because every push to `main` publishes, push to `main` only what is ready to be public; do in-progress work on other branches.

1. One-time setup: create a fine-grained GitHub token with Contents read/write access to `NightShift-proxy` and save it as the `PROXY_REPO_TOKEN` repository secret (Settings → Secrets and variables → Actions). Never paste the token into commands, chat, or tracked files.
2. Commit the intended source changes on `main` and push:

```sh
git add -A
git commit -m "Describe the source change"
git push origin main
```

   `./publish.sh` does the same push after checking that `origin` points to `NightShift-source`, the branch is `main`, and the worktree is clean.
3. Open the Actions tab and confirm the `Publish proxy` run succeeded. In `NightShift-proxy`, check the generated README and `SOURCE_COMMIT.txt`; the recorded source commit should match `git rev-parse HEAD` in the source checkout.

If the workflow fails with a missing-secret error, add `PROXY_REPO_TOKEN` as described above. If the proxy push fails with an authentication error, the token has probably expired or lost access: create a new one and replace the secret, then re-run the workflow from the Actions tab. If dependency installation fails, fix the cause, push again or re-run the job. The workflow's proxy checkout lives in the runner's temporary directory, so each run starts with a fresh clone; if `NightShift-proxy` already matches the commit, the run succeeds without pushing.

Local fallback: `./publish.sh --local` publishes from your machine. Add the token to the local `.env` as `PROXY_REPO_TOKEN=<token>`, and confirm `.env` is ignored with `git check-ignore -q .env` (if this exits nonzero, fix `.gitignore` before adding a token). The script verifies the remote, branch, and clean worktree; installs runtime and transformation dependencies; pushes source `main` with the normal credentials for `origin`; then runs the proxy publish with the token. The proxy publish is not attempted after a source push failure. Because the push also starts the workflow, the local proxy push may be rejected if the workflow publishes first; NightShift-proxy is then already current.

Treat the proxy repository as generated output: make fixes in `NightShift-source`, then publish again. Do not copy distribution files back into the source repo or edit generated proxy files by hand. To create a local build without publishing, use `npm run build:proxy -- /path/to/output`.

## Interactive Entertainment and Service Worker

The Play link opens `public/entertainment.html`, whose page title is Interactive Entertainment. It uses LuminSDK headless mode (catalog UI is custom-built; `init({ headless: true })`) and builds its themed catalog/player with `getGames`, `getImageUrl`, and `getGameUrl`; the standard UI is inside Shadow DOM. Entertainment URLs are single-use; request a fresh one per launch. The player offers a "Route through browser" toggle that reroutes the active game through NightShift (a fresh single-use URL is requested per switch); games stay direct by default. If the catalog fails, "Try in browser" registers a Scramjet frame, reloads the Lumin SDK through it, and retries catalog loading. The free catalog's games are ad-supported from inside the game pages (cross-origin iframes); LuminSDK exposes no ad-free option, so ad removal is a visitor-side ad blocker, not SDK or proxy code. `public/sw.js` routes Scramjet's same-origin requests, proxies static cross-origin subresources (images, fonts, audio, and video) from proxied browser frames, and passes SDK/API requests directly to the browser. Preserve the interactive entertainment bypass. For Lumin failures, inspect Firefox Network details; cross-origin `responseStatus: 0` alone does not prove failure.

## Current Interface Features

The Browser, Play, and Cloak sections fill the app viewport and are selected from the sidebar. Cloaking preferences include a favorite method, a configurable page behind the cloaked tab, and custom tab title/icon values. Bookmark and settings data are stored locally and can be imported or exported; preserve validation and avoid overwriting unrelated browser storage. Sites that load best with a particular transport remember it per domain under `nightshift-site-transports`; the retry button pins a host to the alternate transport, and changing the global transport in Settings clears the remembered list. Tab history tracks in-frame page changes (link clicks, redirects, and SPA pushState) by decoding the proxied frame's destination from its Scramjet URL, so Back/Forward walk a normal browsing session. Keep stripping Scramjet's own `?$io=…` parameters there, and keep the `pushState`/`replaceState` hook that fills in an omitted URL (Scramjet otherwise navigates to `/undefined`). Browsers fetch `<a download>` links without the service worker, so `installFrameHooks` in `public/app.js` intercepts those clicks and reloads them through Scramjet as attachments; `blob:` and `data:` links are saved from the app document. Each saved download is recorded (filename, source URL, size, timestamp) and listed on `nightshift://downloads`, capped at 200 and stored under `nightshift-downloads`. Tabs show each page's real title (`<title>`, hostname fallback). Find-in-page (Ctrl/Command+F) highlights matches inside the active proxied frame using the CSS Custom Highlight API; it reaches into the same-origin frame document and is a no-op where that API is unavailable. WebSocket-heavy AI sites (ChatGPT, Claude, Gemini, and similar) get a tailored loading hint plus a one-click transport retry. Settings offer a sync-XHR opt-in for legacy sites, a Diagnostics section that buffers recent errors for export, and a Privacy & safety section: session-only history (holds history and downloads in memory only, suppressing the `nightshift-browsing-history` and `nightshift-downloads` writes, under `nightshift-session-only`), a configurable panic key that calls `location.replace` to the panic destination, and a one-shot clear of history, downloads, open tabs, and diagnostics (panic key and destination stored under `nightshift-privacy-settings`). The bookmark bar is rendered only when at least one bookmark exists. The home footer credits `palmtree890` with a link to the GitHub profile and a SOURCE link to `NightShift-Network/NightShift-source`.

### Internal Browser Pages and Analytics

The address bar accepts these app-internal URLs: `nightshift://newtab`, `nightshift://settings`, `nightshift://history`, `nightshift://downloads`, `nightshift://bookmarks`, `nightshift://plugins`, `nightshift://about`, `nightshift://privacy`, `nightshift://diagnostics`, `nightshift://shortcuts`, and `nightshift://help`. Keep the route allowlist in `public/app.js` in sync with the bottom navigation in `public/index.html`; unsupported `nightshift://` routes must not be treated as internal pages. Settings opens as an internal destination. History is stored in local storage under `nightshift-browsing-history`, is searchable, and is capped at 500 visits; the History page can clear it. Downloads lists files saved through NightShift and can be cleared; both History and Downloads are held in memory only while session-only history is on. In-tab Back/Forward stacks remain in memory and are separate from the persistent history list. Bookmarks can be opened and removed. Diagnostics shows current connection details and the recent in-memory error buffer. Plugins are loaded from trusted store repositories under the sibling `NightShift-data/plugins/` directory. A store root `plugin.json` with a `plugins` array is the store index; each entry must be a direct child folder name, and that folder contains one plugin's own `plugin.json`, script, and styles. Keep plugin asset paths relative to that plugin folder. Stores without an index retain legacy discovery at the root and one directory below; migrate store repositories to the indexed layout when updating them. `nightshift://plugins` uses local storage to disable selected plugins, which take effect after reload. Plugins may declare `settings: true` in their manifest and register a custom settings panel with `window.NightShiftPlugins.registerSettings(pluginId, renderer)`; the renderer receives a DOM container, saved settings, and a save callback. Plugin settings are namespaced by plugin ID in local storage. Keep the README API example in sync with this contract. Help links to the other internal pages.

The `nightshift://shortcuts` page lists the supported browser keyboard shortcuts. Keep it in sync with the `keydown` handler in `public/app.js`: Ctrl/Command+L focuses the address bar; Ctrl/Command+K opens the quick switcher for tabs, bookmarks, history, and internal pages; Ctrl/Command+Shift+T opens a tab; Ctrl/Command+W or Ctrl+Alt+W closes a tab (or returns the last tab to New tab); Ctrl/Command+D toggles a bookmark for the current website; Ctrl/Command+F opens find-in-page for the active proxied page; Ctrl/Command+Shift+Delete clears browsing data (history, downloads, open tabs, diagnostics); Ctrl/Command+, opens Settings; Ctrl/Command+H opens History; Ctrl/Command+Shift+B opens Bookmarks; Ctrl/Command+Tab and Ctrl/Command+Shift+Tab switch tabs; Ctrl/Command+1–8 selects that tab and Ctrl/Command+9 selects the last tab; Alt+Left/Right navigates the active tab history.

The tab bar's fullscreen control enters fullscreen for the active external site. Hide the browser chrome while fullscreen, leaving the site edge-to-edge beneath a compact address bar and Esc exit control. Escape and the visible Esc button both exit; switching to an internal page also exits fullscreen. Use the native Fullscreen API when available and retain the CSS fullscreen fallback if it is denied.

The app shell loads Umami analytics from `https://umami.palmtree.technology/script.js` using the website ID in `public/index.html`. Preserve this script when editing the document head unless analytics is intentionally removed.

### External Assets

Keep fonts self-hosted. `public/fonts.css` defines the DM Sans and DM Mono faces served from `public/fonts/`; retain their OFL license files when updating the font assets. The main app, 404 page, and entertainment page should not fetch fonts from Google Fonts. LuminSDK remains loaded from its jsDelivr URL by `public/entertainment.html`; preserve its browser-fallback loading behavior. Umami remains an external analytics service as documented above. When adding other external runtime dependencies, prefer a locally pinned asset when licensing and update requirements allow it; ordinary destination website links and search endpoints are not app dependencies.

## Product Naming

Use NightShift as the product name in user-facing branding where it reads naturally. Keep technical descriptions accurate about proxy behavior.
In user-facing copy, refer to NightShift as a browser where it reads naturally.
When explaining the separate source and production repositories, state that the production build minifies HTML and CSS and obfuscates frontend JavaScript to make it less recognizable to web filters that may block the proxy, while the source repository remains readable for development and contributions.

## Tor and Onion Support

Onion-only routing is implemented behind the optional `TOR_SOCKS` environment variable (see `.env.example`). When set, `onion.js` sends `*.onion` destinations through a Tor SOCKS5 proxy (default `127.0.0.1:9050`) and leaves all other traffic on the normal direct path. It injects two hooks into wisp-js: `createOnionDnsMethod` (so `.onion` names skip DNS, which would otherwise fail the stream) and `createOnionTCPSocketClass` (passed to `routeRequest` as `conn_options.TCPSocket`, dialling onion hosts over SOCKS and everything else directly). Because both Epoxy and libcurl terminate at the same wisp-js server, onion routing covers both transports. Onion requests fail closed: there is no direct or DNS fallback, so if Tor is unreachable the connection simply fails. Server-side Tor does not anonymize a user's connection to NightShift. Client input of a bare `*.onion` host defaults to `http://` in `normalizeInput`. While an `.onion` page loads, the page-loading note shows a Tor-specific patience message and the alternate-transport retry button is hidden, since switching transports cannot change the server-side onion route.

The VPS installer provisions Tor for Docker deployments, and the bundled Tor sidecar is enabled by default: a never-configured install resolves to the sidecar unless `--no-tor` is passed, while an explicit saved `--no-tor`/`--tor-socks` choice is preserved on re-runs. `setup.sh --tor` starts the bundled Tor sidecar (built from `tor.Dockerfile`, reached at `tor:9050` on the private compose network, no published host port) under the compose `tor` profile and sets `NIGHTSHIFT_TOR_SOCKS=tor:9050`. `setup.sh --tor-socks HOST:PORT` points at an existing Tor SOCKS proxy instead (the app container exposes `host.docker.internal` for a host daemon). `setup.sh --no-tor` disables onion routing and removes the sidecar. The choice persists in `.nightshift.env` (`NIGHTSHIFT_TOR_SIDECAR`, `NIGHTSHIFT_TOR_SOCKS`) and applies on `--start`/`--stop`/`--restart`/`--update`. After `up`, `ensure_tor_sidecar` verifies the `nightshift-tor` container is actually running when onion routing is enabled and warns loudly otherwise, so the app never has `TOR_SOCKS` set without a reachable Tor (which would turn every onion request into a silent failure). `--update` re-execs the freshly pulled script (guarded by `NIGHTSHIFT_UPDATE_REEXEC`) so the sidecar/profile logic fully applies in one pass rather than running a half-old/half-new script after `git pull`. The `Dockerfile` must copy `onion.js` alongside `server.js`, or the container crashes on import.

Still pending before this is production-ready: end-to-end verification against a live onion over both transports and confirming the fail-closed behavior when Tor is stopped. Routing all traffic (not just onion) through Tor is intentionally not supported.
