import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformFile } from "./transform.mjs";

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.resolve(process.argv[2] || path.join(sourceRoot, "dist/proxy"));

const defaultOutputDir = path.join(sourceRoot, "dist/proxy");
if (outputDir === sourceRoot || outputDir.startsWith(`${sourceRoot}${path.sep}`) && outputDir !== defaultOutputDir) {
  throw new Error("Choose a separate output directory or the proxy repository checkout.");
}

const SOURCE_ONLY = /^(AGENTS\.md|CLAUDE\.md|scripts\/(publish-proxy|build-static|transform)\.mjs|(\.github|docs|static|tests)\/.*)$/;
const trackedFiles = execFileSync("git", ["ls-files", "-z"], { cwd: sourceRoot, encoding: "utf8" })
  .split("\0")
  .filter(Boolean)
  .filter(file => !SOURCE_ONLY.test(file));
const desiredFiles = new Set([...trackedFiles, "README.md", "SOURCE_COMMIT.txt"]);
mkdirSync(outputDir, { recursive: true });
let existingFiles = [];
if (existsSync(path.join(outputDir, ".git"))) {
  existingFiles = execFileSync("git", ["ls-files", "-z"], { cwd: outputDir, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

for (const file of existingFiles) {
  if (file.startsWith(".github/") || desiredFiles.has(file)) continue;
  rmSync(path.join(outputDir, file), { force: true });
}

for (const file of trackedFiles) {
  const sourcePath = path.join(sourceRoot, file);
  const outputPath = path.join(outputDir, file);
  mkdirSync(path.dirname(outputPath), { recursive: true });

  if (/^public\/.*\.(js|css|html)$/.test(file)) {
    writeFileSync(outputPath, await transformFile(file, readFileSync(sourcePath, "utf8")));
  } else {
    cpSync(sourcePath, outputPath);
  }
}

const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: sourceRoot, encoding: "utf8" }).trim();
writeFileSync(path.join(outputDir, "SOURCE_COMMIT.txt"), `${sourceCommit}\n`);
writeFileSync(path.join(outputDir, "README.md"), `# NightShift Proxy

NightShift is a self-hosted web proxy with a tabbed dark-mode interface. This repository contains the generated distribution. The readable source code is maintained in [NightShift-source](https://github.com/NightShift-Network/NightShift-source).

## Easy VPS setup

For a Debian or Ubuntu VPS with a public domain pointed at its IP address, allow inbound TCP ports 80 and 443, then run:

\`\`\`sh
git clone https://github.com/NightShift-Network/NightShift-proxy.git
cd NightShift-proxy

# Run interactively:
sudo ./setup.sh

# Or supply domain(s) and email directly:
sudo ./setup.sh --domain proxy.example.com --email you@example.com
\`\`\`

List every hostname in one command. The setup script requests a single ACME certificate covering all hostnames and configures all of them in Nginx. Hostnames can be space-separated, comma-separated, or supplied with repeated --domain flags:

\`\`\`sh
sudo ./setup.sh --domain proxy.example.com www.example.com --email you@example.com
\`\`\`

Every hostname must resolve to this VPS, and inbound ports 80 and 443 must be open. Setup verifies HTTPS for each hostname before reporting success.

The setup script installs Docker, Nginx, and Certbot as needed, starts NightShift, configures HTTPS, and enables certificate renewal. Replace the example domain and email with your own values.

For management after setup, use \`sudo ./setup.sh --start\`, \`--stop\`, \`--restart\`, or \`--logs\`. To update the running installation after pulling new repository changes, run \`sudo ./setup.sh --update\`.

## Usage stats

Anonymous usage stats are off by default, and guided setup asks whether to turn them on to help improve NightShift. When they are on, visits are counted by NightShift's own Umami analytics server. The stats include your site's domain name. Each person can still turn this off in **Settings > Privacy & safety**, and it stays off in browsers that send Do Not Track or Global Privacy Control. To turn it on without the question, install with \`--analytics\`, or run \`sudo ./setup.sh --enable-analytics\` on a running install; \`--disable-analytics\` turns it off again. For Node.js or Docker Compose, set \`NIGHTSHIFT_ANALYTICS=on\` in the environment.

## Run with Node.js

Requirements: Node.js and npm, plus network access for package installation and outbound Wisp connections.

\`\`\`sh
git clone https://github.com/NightShift-Network/NightShift-proxy.git
cd NightShift-proxy
npm install
npm start
\`\`\`

Open http://localhost:3000. To use another port, set \`PORT\`, for example \`PORT=8080 npm start\`.

## Keep it running with PM2

From the NightShift-proxy directory, install PM2 and start NightShift as a managed process:

\`\`\`sh
npm install -g pm2
PORT=3000 pm2 start server.js --name nightshift
pm2 save
pm2 startup
\`\`\`

Run the platform-specific command printed by \`pm2 startup\` (it may require \`sudo\`), then run \`pm2 save\` again. Check the process with \`pm2 status\`, view logs with \`pm2 logs nightshift\`, and restart after server changes with \`pm2 restart nightshift\`.

## Using NightShift

Open the NightShift page in your browser, enter a website address or search term, and press Enter. The Browser, Play, and Cloak sections are available from the sidebar. Proxy preferences and bookmarks are stored in that browser.

## Features

- Multi-tab browsing with internal pages for New Tab, Settings, History, Bookmarks, Shortcuts, Diagnostics, About, Privacy, and Help
- Quick switcher (\`Ctrl+K\` / \`⌘K\`) for open tabs, bookmarks, browsing history, and internal pages
- Keyboard shortcuts including \`Ctrl+Shift+T\` to open a tab and \`Ctrl+W\` or \`Ctrl+Alt+W\` to close one
- Full-screen browsing with a compact address bar and Escape exit
- Editable homepage, configurable quick-access shortcuts, and a bookmarks bar that appears when bookmarks are saved
- Search choices for DuckDuckGo, Brave, Startpage, Palmtree Search, and custom URL templates
- Epoxy and libcurl transport choices
- Optional \`about:blank\` and blob-tab cloaking, with configurable tab title, icon, and page shown behind the cloaked tab
- Interactive Entertainment catalog and player powered by LuminSDK, with an option to route selected experiences through the browser
- Browser-local preferences and import/export for search, transport, quick access, cloaking, and bookmarks

## Run with Docker Compose

\`\`\`sh
git clone https://github.com/NightShift-Network/NightShift-proxy.git
cd NightShift-proxy
docker compose up -d --build
\`\`\`

By default, Compose binds the app to \`127.0.0.1:3005\`. Open http://127.0.0.1:3005 to use it locally. For remote access, put it behind HTTPS and configure the reverse proxy to support WebSocket upgrades on \`/wisp/\`; service workers require HTTPS outside localhost. Restrict public access or add authentication before exposing an instance, since anyone who can reach it can use it.

## Updating

For a Node.js install, pull the latest proxy repository changes, run \`npm install\`, and restart NightShift. For Docker Compose, pull the changes and rebuild with \`docker compose up -d --build\`.

## Source code

Browse the readable code, report issues, or contribute at [NightShift-source](https://github.com/NightShift-Network/NightShift-source). The frontend in \`public/\` is generated from that repository. This release was built from source commit \`${sourceCommit}\`.
`);
console.log(`Built NightShift Proxy from ${sourceCommit} into ${outputDir}`);
