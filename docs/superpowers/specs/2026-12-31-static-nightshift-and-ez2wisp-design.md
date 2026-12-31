# Static NightShift and ez2wisp

Status: design reviewed with the owner; plans written. "(my call)" marks choices the owner has not confirmed.

## Why

Let people run NightShift on free static hosts, without renting a VPS, by pointing it at any Wisp server. ez2wisp makes running that Wisp server easy, equally on a PC/laptop and on a VPS.

## Goals

- A static NightShift that works on GitHub Pages, Vercel and Render static with no build step for the person deploying it.
- Connects to any existing Wisp server, not only ez2wisp.
- ez2wisp gets from nothing to a working connect link with one command, on a PC or a VPS.

## Non-goals

- GitHub Pages project sites (`username.github.io/repo/`). The site must be at the top of its domain.
- Changing how the normal NightShift server behaves.
- Accounts, per-user keys, or usage statistics.
- Keeping a PC awake or starting ez2wisp at PC login.

## Approaches

**Static site**
1. **Separate repo generated from NightShift-source (picked by the owner).** Users copy it and deploy. One source of truth; a second generated repo to publish.
2. Static build inside NightShift-source. One fewer repo, but every user needs Node or a build setting.
3. Hand-maintained separate repo. Simple at first, then drifts from the main app.

**ez2wisp reach**
1. **Cloudflare tunnel everywhere, plus direct HTTPS for a VPS with a domain (my call).** Same steps on PC and VPS; no router or firewall changes.
2. Direct HTTPS only. Impractical on home internet.
3. Free IP-based hostnames such as sslip.io for a VPS without a domain. Rejected: users share a certificate limit that has been exhausted before.

## Repos

- `NightShift-static` (my name): generated, never hand-edited. Published by the existing workflow alongside NightShift-proxy.
- `ez2wisp`: readable source, its own repo. Local folder: `NightShift/ez2wisp`.

## Static NightShift

**Contents.** The ready-to-serve site sits at the repo root: `public/`, the Scramjet, controller, Epoxy and libcurl files, official plugins with a prebuilt plugin list, `.nojekyll`, and small Vercel and Render config files. About 10 MB. The login and blocked pages are left out. The search-suggestions plugin is left out because it needs a server.

**GitHub Pages naming.** The README tells users to name their copy `username.github.io`. If the site is opened from a subfolder, an inline message (it cannot rely on other files loading) says to rename the repo to `username.github.io`, or use a custom domain. An account has only one such site.

**Choosing a server.**
- Order: server saved in this browser, then the deployer's preset, then the "Connect a Wisp server" screen.
- The preset is one value in a config file at the repo root. The README warns that anyone visiting can read it, including its key.
- Settings has a Wisp server field with Test and Save. Diagnostics shows the active server with its path hidden.
- Browser and Play both use the chosen server.
- Input accepts `wss://` or `https://`, and a trailing `/` is added. `ws://` is accepted only for localhost, since browsers block it from HTTPS pages.
- Test opens the socket and waits for the first Wisp packet, so an ordinary WebSocket server does not pass. Timeout: 10 seconds.
- If the server stops answering, the error offers "Change server".

**Connect links.** `https://site/#wisp=<encoded address>`. The part after `#` is not sent to the host. It is read and removed from the address bar before analytics loads. The user sees the server's hostname and must confirm before it is saved.

**Mode switch.** The build marks the site as static. Without that mark, NightShift keeps using its own `/wisp/`.

**Label.** The static version says "Static Edition" beside the NightShift name and on the About page.

**Analytics.** Umami stays, matching NightShift-proxy (my call).

## ez2wisp

A Node 20+ program using wisp-js, with few other dependencies. Windows, macOS and Linux.

**PC or laptop**
1. Run `npx github:NightShift-Network/ez2wisp`.
2. It downloads cloudflared if missing (pinned official release, checksum verified), starts everything, and opens the control page.
3. The control page shows status, address, Copy, Open NightShift, QR code, New key and Stop. It asks once for the user's NightShift site address, needed for Open NightShift and the QR code.

**VPS**
1. Run one install command on Debian or Ubuntu. It installs Node if needed and sets up a service that survives reboots.
2. It asks how to connect:
   - **Quick Cloudflare address:** no account or domain. Changes on restart.
   - **My Cloudflare tunnel:** paste a tunnel token and hostname. Fixed address, no open ports.
   - **My domain:** Caddy gets the HTTPS certificate. Needs ports 80 and 443; if they are in use, stop and say so without changing the existing web server.
3. It prints the address, connect link and QR code in the terminal. `ez2wisp status`, `link`, `new-key`, `logs` and `uninstall` manage it.

The Cloudflare tunnel option is also available on a PC. A Dockerfile covers Render and similar hosts, taking the port and key from the environment.

**Rules**
- The address contains a random key of at least 128 bits: `wss://host/<key>/`. A wrong key is refused. The key persists across restarts. New key disconnects everyone.
- The control page listens on this computer only, on a different port from the Wisp server, so the tunnel can never expose it. It rejects requests from other websites.
- The Wisp server listens on this computer only, except in the container.
- Private, home-network and loopback destinations stay blocked. Outgoing port 25 is blocked to prevent spam (my call).
- Keys are never logged; wisp-js logs connection paths at its info level, so that level stays off.
- DNS settings match NightShift. No per-host stream limit: it crashes wisp-js.
- If the tunnel drops, status says so and it reconnects. If the address changed, the page highlights the new one.
- The first run says that visitors' traffic comes from this internet connection, so share the link only with trusted people.

## Known limits

- Cloudflare quick tunnels have no uptime promise and allow 200 requests in progress at once. The fixed options avoid this.
- Tested 2026-12-31 with cloudflared 2026.12.2: a Wisp connection through a quick tunnel loaded https://example.com, and a wrong key was refused with 404.

## Checking it works

- Automated: address parsing, server choice order, connect link handling, key checks, control page isolation, blocked private destinations.
- By hand: load a real page through the static build and ez2wisp on both transports; the Play page; the subfolder message; one deploy each to GitHub Pages, Vercel and Render; ez2wisp on a PC and a fresh VPS in all three modes.

## Left to the builder

File layout, module boundaries, control page styling (match NightShift), and exact wording.
