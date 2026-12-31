# NightShift Static Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate a `NightShift-static` repo that works on static hosts and connects to any Wisp server.

**Architecture:** One new browser file, `public/wisp-config.js`, decides which Wisp server to use. The Browser and Play pages both ask it. A build script assembles the site and adds `config.js`, whose presence switches static mode on; without it, NightShift behaves as today.

**Tech Stack:** Plain browser JavaScript, Node build scripts, `node:test`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-31-static-nightshift-and-ez2wisp-design.md`

## Global Constraints

- Work on branch `static-build`. Pushing `main` publishes to the public, so the owner decides when to merge and push.
- The normal version keeps using its own `/wisp/` with no visible change.
- The site must be at the top of its domain.
- Keep COEP off and keep the service worker's direct path for Play.
- Browser JavaScript, CSS and HTML go through the same transformations as NightShift-proxy.
- Two-space indent, existing `nightshift-` storage naming, no new runtime dependencies.
- Keep `AGENTS.md`, `CLAUDE.md` and `README.md` in step.

## Review Focus

- Saved server goes away (quick tunnel restarted): show "Change server", not an endless load (Task 2).
- Address pasted with spaces, `https://`, or no final `/`: accept and correct it (Task 1).
- Connect link opened when a server is already saved: ask before replacing it; Cancel keeps the old one (Task 2).
- Browser storage blocked: the server works for this visit and the page does not crash (Task 1).
- Play opened directly with no server chosen: send the user to the connect screen (Task 2).

---

### Task 1: Wisp server selection

**Files:** Create `public/wisp-config.js`; Modify `package.json` (add `"test": "node --test tests/"`); Test `tests/wisp-config.test.js` (load the file in `node:vm` with fake `window`, `location`, `localStorage`, `WebSocket`)

**Interfaces — Produces** `window.NightShiftWisp`:
- `isStatic: boolean`: whether `window.NIGHTSHIFT_STATIC` exists
- `normalize(input: string): string`: throws `Error` with a message suitable for the user
- `current(): string`: saved, then preset, then `""` in static mode; otherwise this site's `/wisp/`
- `save(url): void`, `reset(): void`; storage key `nightshift-wisp-url`
- `pending: string`: address from a `#wisp=` link, read once at load
- `test(url, timeoutMs = 10000): Promise<void>`
- `redacted(url): string`: for example `wss://host/…`

- [ ] **Step 1: Write failing tests**
  - `" https://a.example/k "` and `"wss://a.example/k"` both become `wss://a.example/k/`.
  - `ws://localhost:8787/k` is accepted; `ws://a.example/`, `ftp://a.example/`, `""` and an address containing a username are rejected.
  - Selection order is saved, preset, empty. Non-static mode always returns `wss://<host>/wisp/` (`ws:` on HTTP), even with a saved value.
  - Storage that throws: `save` keeps the value in memory for this visit.
  - `#wisp=<encoded>` sets `pending` and removes the hash with `history.replaceState`; an invalid one is removed and leaves `pending` empty. Non-static mode leaves the hash alone.
  - `test` resolves when the first binary message starts with byte `3` and stream id `0`; it rejects on any other message, on close, and at timeout. It always closes the socket.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL, file missing.
- [ ] **Step 3: Implement** as an immediately invoked function with no imports.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** "Add Wisp server selection".

### Task 2: Connect screen, Settings and Play

**Files:** Modify `public/index.html`, `public/app.js` (`buildDiagnostics`, `getBrowserController`, `makeTransport`, settings submit), `public/entertainment.html` (`loadBrowserTransport`), `public/style.css`

**Interfaces — Consumes:** `window.NightShiftWisp` from Task 1.

- [ ] **Step 1: Load `/wisp-config.js`** in the head of both pages, not deferred, before Umami, so analytics never sees a connect link.
- [ ] **Step 2: Replace all four hard-coded `/wisp/` addresses** with `NightShiftWisp.current()`. Diagnostics uses `redacted()`.
- [ ] **Step 3: Add the connect screen** (static mode only, when `current()` is empty). Title "Connect a Wisp server", address field, "Test and connect", and a link to ez2wisp. Save only after the test passes.
- [ ] **Step 4: Handle `pending`.** Ask "Use this Wisp server?" with the hostname, and "Your browsing will go through it. Only connect to servers you trust." Connect tests, then saves; Cancel changes nothing. Never connect before the user confirms.
- [ ] **Step 5: Add a Settings section** (static mode only): address, Test, Save, and "Use site default" when there is a preset. A changed server reloads the page. Do not nest a form inside `#settings-form`.
- [ ] **Step 6: Handle an unreachable server.** In static mode, when a page fails to load, run `test(current())`; if it fails, show "Can't reach your Wisp server" with Retry and Change server.
- [ ] **Step 7: Play** without a server returns to `/`, which shows the connect screen. Direct games do not need Wisp, so redirect only when browser routing is requested.
- [ ] **Step 8: Show "Static Edition"** (static mode only) beside the NightShift name on the Browser and Play pages, and on `nightshift://about`.
- [ ] **Step 9: Check in a browser** with `npm start`: normal browsing on both transports, Play, Settings and diagnostics are unchanged, with no server field shown. Run `npm test`. Expected: PASS.
- [ ] **Step 10: Commit** "Let static builds choose a Wisp server".

### Task 3: Static build

**Files:** Create `scripts/transform.mjs` (transformations moved out of `publish-proxy.mjs`), `scripts/plugins.mjs` (plugin scanning moved out of `server.js`), `scripts/build-static.mjs`, `static/README.md`, `static/vercel.json`, `static/render.yaml`; Modify `scripts/publish-proxy.mjs`, `server.js`, `Dockerfile`, `package.json`; Test `tests/build-static.test.js`

**Interfaces — Produces:**
- `listPlugins(root): Promise<Plugin[]>`: same output as today's `/api/plugins`
- `transformFile(name, text): Promise<string>`
- `npm run build:static -- <output> --plugins <store folder>`

Output root: transformed `public/`; `/scram`, `/controller`, `/epoxy`, `/libcurl` containing only the files the pages load; `/plugins/official/…`; `/api/plugins` as a JSON file; `config.js` with `window.NIGHTSHIFT_STATIC = { wisp: "" };` left readable; `.nojekyll`; host configs; README; `SOURCE_COMMIT.txt`.

- [ ] **Step 1: Write failing tests**
  - Every file above exists, and every local `src`/`href` in the built pages resolves to a file.
  - `/api/plugins` parses, excludes `search-suggestions`, and every asset it names exists.
  - `blocked*.html`, `test-lumin.html`, `.env`, `server.js`, `auth.js` and source maps are absent.
  - `config.js` loads before `wisp-config.js`, which loads before Umami, on both pages.
  - The build refuses to write into the source root.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add an inline script to the built `index.html`: if the path is not `/` or `/index.html`, replace the page with "This site needs to be at the top of its address. On GitHub, rename this repository to `<username>.github.io`, or connect a custom domain." Fill in the username from the hostname on `github.io`. Copy the new `scripts/plugins.mjs` in the Dockerfile, since `server.js` now needs it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS. Build the proxy before and after the refactor and confirm the same file list. Run `docker build .` and confirm `/api/plugins` still responds.
- [ ] **Step 5: Full check.** Serve the build with a plain static server and run ez2wisp. Test the connect link, a real page on both transports, a plugin, Play through the browser, a stopped server, and a `/repo/` subfolder.
- [ ] **Step 6: Write `static/README.md`:** fork the repo and name it `username.github.io`, turn on Pages from the `main` branch root; then Vercel; then Render static (publish folder `.`); setting a preset, with the warning that visitors can read it; getting updates with Sync fork.
- [ ] **Step 7: Commit** "Add static build".

### Task 4: Publishing and docs

**Files:** Modify `scripts/sync-proxy.mjs`, `.github/workflows/publish-proxy.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`

- [ ] **Step 1: Make `sync-proxy.mjs` take a target,** `proxy` (default) or `static`, choosing the repo and build script. The static target clones `NightShift-Network/official-plugins` into its temporary folder. Commit only when files changed, as now.
- [ ] **Step 2: Add a separate workflow job** for the static target, so a failure there cannot block NightShift-proxy. An empty new repo must also work.
- [ ] **Step 3: Update the docs,** including `npm test` and the token's new repo.
- [ ] **Step 4: Commit** "Publish NightShift-static".

### Task 5: Go live (each step needs the owner's go-ahead)

- [ ] Create public repos `NightShift-Network/NightShift-static` and `NightShift-Network/ez2wisp`; push ez2wisp.
- [ ] Owner gives the `PROXY_REPO_TOKEN` secret write access to `NightShift-static`.
- [ ] Merge `static-build` and push `main`; confirm both publishing jobs pass.
- [ ] Deploy once each to GitHub Pages, Vercel and Render, and load a page through ez2wisp on each.
