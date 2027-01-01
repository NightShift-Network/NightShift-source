<div align="center">
  <img src="public/images/nightshift.png" alt="NightShift logo" width="96" height="96">
  <h1>NightShift</h1>
  <p><strong>Your window to the web, after dark.</strong></p>
  <p>A self-hosted browser with proxied browsing, tabs, cloaking, and interactive entertainment.</p>
</div>

NightShift uses [Scramjet](https://github.com/MercuryWorkshop/scramjet) for browser traffic and [Wisp](https://github.com/MercuryWorkshop/wisp-js) for WebSocket transport. For production installs, use the [NightShift-proxy repository](https://github.com/NightShift-Network/NightShift-proxy), which contains the generated distribution. This repository, [NightShift-source](https://github.com/NightShift-Network/NightShift-source), contains the readable source for development and contributions.

The two repositories serve different purposes: the source stays readable for development, while the publisher minifies HTML and CSS and obfuscates frontend JavaScript for the production distribution. These transformations make the deployed files less directly readable to web filters that may try and block the proxy while keeping the source code open.

## Host the Static Edition

**Try it: [nightshift-network.github.io](https://nightshift-network.github.io)**. Bring your own Wisp server; the site asks for its address.

[NightShift-static](https://github.com/NightShift-Network/NightShift-static) runs entirely in the browser, so you can host it free on GitHub Pages or Render. It connects to any Wisp server. [ez2wisp](https://github.com/NightShift-Network/ez2wisp) runs one on a PC, laptop, or VPS with one command. Search suggestions and password protection need the server version.

## Deploy on a VPS

The supported VPS installer is `setup.sh`. It targets Debian and Ubuntu and configures Docker, Nginx, HTTPS, and certificate renewal.

You need a domain pointed at the VPS and inbound TCP ports 80 and 443 open. Clone the proxy distribution repository on the VPS:

```sh
git clone https://github.com/NightShift-Network/NightShift-proxy.git
cd NightShift-proxy
sudo ./setup.sh
```

The installer prompts for the domain and email, and asks whether to share anonymous usage stats (off unless you say yes). Or provide them directly (multiple hostnames can be space separated):

```sh
sudo ./setup.sh --domain nightshift.example.com www.example.com --email you@example.com
```

The container binds to `127.0.0.1:3005` by default. Choose another loopback port with `--port PORT`.

### Manage the VPS instance

```sh
sudo ./setup.sh --start
sudo ./setup.sh --stop
sudo ./setup.sh --restart
sudo ./setup.sh --logs
sudo ./setup.sh --update
```

When a newer version is out, `setup.sh` tells you the next time you run it. `--update` fast-forwards the checkout and rebuilds the container; it requires a clean Git working tree. To remove the container and Nginx site, run `sudo ./setup.sh --remove`. Add `--delete-certificate` to remove its Let's Encrypt certificate too.

### Password protection

NightShift can optionally require a password before anything (the UI, the service worker, and the `/wisp/` transport) is served. It is **off by default**.

```sh
sudo ./setup.sh --domain example.com --email you@example.com --password   # at install time
sudo ./setup.sh --set-password      # set or change it on a running install
sudo ./setup.sh --remove-password   # turn it off
sudo ./setup.sh --enable-blocked-page   # disguise the sign-in (running install)
sudo ./setup.sh --disable-blocked-page  # back to the normal sign-in page
```

`--password` prompts twice (min 8 characters); use `--password-file FILE` for unattended installs, and `--interactive` offers the choice in the wizard. Only a salted scrypt hash and a random session secret are stored, in the root-only `.nightshift.env`. Optionally, `--blocked-page` (install) or `--enable-blocked-page` (running install) shows signed-out visitors a fake "This page is blocked" screen at every address instead of the sign-in form; click its icon (or go to `/login`) to sign in. The screen is styled to match the visitor's browser (Edge, Firefox, Safari, or Chrome for everything else). It is off by default; `--disable-blocked-page` turns it off. For local `npm start`, set `AUTH_BLOCKED_PAGE=on`. Sign-in sets a signed 30-day `HttpOnly` cookie, repeated failures lock an address out for 15 minutes, and Settings → Privacy & safety shows a Log out button. Changing or removing the password signs everyone out. For local `npm start`, set `AUTH_PASSWORD=...` in `.env` or the environment.

### Usage stats

Anonymous usage stats are off by default. You can turn them on to help improve NightShift: visits to your server are then counted by NightShift's own Umami analytics server. The stats include your site's domain name. Each person can still turn this off in **Settings → Privacy & safety**, and it stays off in browsers that send Do Not Track or Global Privacy Control. When it is off, the analytics script is never loaded.

Guided setup asks about this. You can also choose with a flag:

```sh
sudo ./setup.sh --domain example.com --email you@example.com --analytics   # at install time
sudo ./setup.sh --enable-analytics    # on a running install
sudo ./setup.sh --disable-analytics   # turn it off again
```

For Node.js, set `NIGHTSHIFT_ANALYTICS=on` in the environment before `npm start`.

### Tor onion sites

NightShift routes `.onion` destinations through Tor while leaving all other traffic direct. A bundled Tor sidecar is **enabled by default**; the installer starts it automatically. To disable onion routing:

```sh
sudo ./setup.sh --no-tor
```

Use `sudo ./setup.sh --tor-socks HOST:PORT` to route through an existing Tor SOCKS proxy instead, or `sudo ./setup.sh --tor` to re-enable the bundled sidecar after disabling it. NightShift runs in a container, so `HOST` must be reachable from inside it: for a Tor daemon running on the host use `host.docker.internal:9050` (not `127.0.0.1`, which is the container itself); for Tor in another container, use that container's name. Only `.onion` traffic uses Tor, and onion requests fail closed if Tor is unreachable. Server-side Tor does not anonymize your connection to NightShift.

#### Check onion routing

Run a one-command health check any time `.onion` sites won't load:

```sh
sudo ./setup.sh --tor-status
```

It reports whether onion routing is on, whether the Tor sidecar is running, its bootstrap progress, and whether the app can reach it — and prints the exact command to fix anything that's wrong.

#### Troubleshooting

If a `.onion` site fails to load (often surfaced as *"error code 52: Server returned nothing"*), it almost always means onion routing is enabled in the app but the Tor proxy isn't reachable — a freshly started Tor needs up to a minute to reach **100% bootstrapped**, after which onion sites load. Run `sudo ./setup.sh --tor-status`; if it reports the sidecar isn't running, `sudo ./setup.sh --update --tor` rebuilds and starts it. (Normal, non-onion websites are unaffected by Tor and keep working regardless.)

### Plugins

Plugin stores are trusted Git repositories installed beside the checkout in `NightShift-data/plugins/` and mounted read-only in the container. Add stores with `sudo ./setup.sh --plugins` or `sudo ./setup.sh --plugin-url GIT_URL`; list them with `sudo ./setup.sh --plugins list` and remove one with `sudo ./setup.sh --remove-plugin STORE_NAME`.

Each indexed store has a root `plugin.json` listing direct child plugin folders. Each plugin folder contains its own `plugin.json` and assets. Plugins run in the NightShift page with its browser permissions, so install only stores you trust.

The server also offers `POST /api/suggest` (`{"q": "…"}` returns `{"suggestions": […]}`) for the official Search Suggestions plugin. It forwards the text to DuckDuckGo directly from the server, not through the browser transport or Tor. NightShift itself never calls it, so nothing is sent unless a plugin that uses it is enabled.

## Develop from source

Use these instructions only if you want to work on NightShift. Production users should install from [NightShift-proxy](https://github.com/NightShift-Network/NightShift-proxy).

Requirements: Node.js, npm, and network access for package installation and outbound Wisp connections.

```sh
git clone https://github.com/NightShift-Network/NightShift-source.git
cd NightShift-source
npm install
npm start
```

Open `http://localhost:3000`. Set `PORT` to use another port, for example `PORT=8080 npm start`. For remote access, use HTTPS and configure WebSocket upgrades for `/wisp/`; restrict access or add authentication before making an instance public.

### Run in the background with PM2

PM2 keeps NightShift running and can restore it after a reboot:

```sh
npm install -g pm2
PORT=3000 pm2 start server.js --name nightshift
pm2 save
pm2 startup
```

Run the platform-specific command printed by `pm2 startup`, then run `pm2 save` again. Manage the process with `pm2 status`, `pm2 logs nightshift`, `pm2 stop nightshift`, or `pm2 restart nightshift`.

### Expose it with Cloudflare Tunnel

Install `cloudflared` on the host, create a named tunnel, and configure its public hostname to route to `http://localhost:3000` (or the port selected with `PORT`). Cloudflare Tunnel supports NightShift's `/wisp/` WebSocket connection. See Cloudflare's [tunnel routing guide](https://developers.cloudflare.com/tunnel/concepts/routing/) and [WebSocket FAQ](https://developers.cloudflare.com/cloudflare-one/faq/cloudflare-tunnels-faq/).

## Features

- Multi-tab browsing, keyboard shortcuts, history, bookmarks, and quick switcher
- Epoxy and libcurl transports with per-site preferences
- Internal `nightshift://` pages, settings, diagnostics, and plugin support
- Cloaking options and a separate interactive entertainment catalog
- Local import and export for browser settings and bookmarks

Site compatibility varies, and some destinations restrict proxy traffic or depend on browser features that are difficult to proxy.

## AI usage

NightShift is developed with the help of AI coding assistants, mainly Anthropic's Claude Code. The maintainer directs the work, and commits made with its help carry a `Co-Authored-By` trailer. The same note appears on the in-app `nightshift://about` page.

## Source and distribution

Make changes in this readable source repository. The publisher generates the distribution by obfuscating frontend JavaScript and minifying HTML and CSS. Do not edit generated files by hand.

Publishing is automatic: every push to `main` runs the **Publish proxy and static** GitHub Actions workflow (`.github/workflows/publish-proxy.yml`), which builds both distributions and pushes them to `NightShift-proxy` and `NightShift-static`. The static build also goes to `nightshift-network.github.io`, the hosted copy. The workflow reads a `PROXY_REPO_TOKEN` repository secret (Settings → Secrets and variables → Actions) holding a fine-grained token with Contents read/write access to all three repositories. It can also be started by hand from the Actions tab with **Run workflow**.

```sh
git add -A
git commit -m "Describe the change"
git push origin main
```

`./publish.sh` checks that you are on a clean `main` pointing at `NightShift-source` and pushes it, leaving the publish to the workflow. To publish from your own machine instead (for example, if Actions is unavailable), put `PROXY_REPO_TOKEN` in an ignored local `.env` file and run:

```sh
./publish.sh --local
```

To build locally without publishing:

```sh
npm run build:proxy -- /path/to/output
npm run build:static -- /path/to/output --plugins /path/to/official-plugins
```

Both builds need the transformation tools: `npm install --no-save --package-lock=false clean-css@5 html-minifier-terser@7 javascript-obfuscator@4`. Run the tests with `npm test`; the static build tests need those tools too.

The generated `SOURCE_COMMIT.txt` records the source revision used for the build.
