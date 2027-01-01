import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { listPlugins } from "../plugins.js";
import { transformFile } from "./transform.mjs";

const require = createRequire(import.meta.url);
const packageDist = name => path.dirname(require.resolve(name));
const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { positionals, values } = parseArgs({ allowPositionals: true, options: { plugins: { type: "string" } } });
if (!positionals[0] || !values.plugins) throw new Error("Usage: npm run build:static -- <output folder> --plugins <official-plugins folder>");
const output = path.resolve(positionals[0]);
const pluginStore = path.resolve(values.plugins);

// Copies compare their own version with the published version.json.
const { version, importantVersion } = JSON.parse(await fs.readFile(path.join(sourceRoot, "package.json"), "utf8"));
for (const value of [version, importantVersion]) {
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error("Set version and importantVersion in package.json to three numbers, like 1.2.0.");
}
if (importantVersion.localeCompare(version, "en", { numeric: true }) > 0) throw new Error("importantVersion in package.json cannot be newer than version.");

const contains = (parent, child) => child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : parent + path.sep);
if (contains(sourceRoot, output) || contains(output, sourceRoot)) throw new Error("Choose a separate output folder, outside NightShift-source.");

// Start clean, but only ever clear a folder this script filled before. The
// proxy build also writes SOURCE_COMMIT.txt, so that alone proves nothing.
const present = (await fs.readdir(output).catch(() => [])).filter(name => name !== ".git");
const earlierBuild = ["SOURCE_COMMIT.txt", ".nojekyll", "config.js"].every(name => present.includes(name)) && !present.includes("server.js") && !present.some(name => name.startsWith(".env"));
if (!earlierBuild && present.some(name => !["README.md", "LICENSE"].includes(name))) {
  throw new Error(`${output} has other files in it. Choose an empty folder or an earlier static build.`);
}

// List the plugins now, since there is no server to do it later. Search
// suggestions need one, so that plugin is left out.
const pluginFiles = new Map();
const staging = await fs.mkdtemp(path.join(os.tmpdir(), "nightshift-plugins-"));
try {
  await fs.cp(pluginStore, path.join(staging, "official"), { recursive: true, filter: source => path.basename(source) !== ".git" });
  const plugins = (await listPlugins(staging)).filter(plugin => plugin.id !== "search-suggestions");
  if (!plugins.length) throw new Error(`No plugins found in ${pluginStore}`);
  for (const url of plugins.flatMap(plugin => [plugin.script, ...plugin.styles]).filter(Boolean)) {
    const name = decodeURIComponent(url.slice(1));
    pluginFiles.set(name, await fs.readFile(path.join(staging, name.slice("plugins/".length))));
  }
  pluginFiles.set("plugins/index.json", JSON.stringify(plugins));
} finally {
  await fs.rm(staging, { recursive: true });
}

for (const name of present) await fs.rm(path.join(output, name), { recursive: true });

const target = (...parts) => path.join(output, ...parts);
async function write(file, content) {
  await fs.mkdir(path.dirname(target(file)), { recursive: true });
  await fs.writeFile(target(file), content);
}

// Runs before anything else, because no other file loads from a subfolder.
function checkLocation() {
  if (location.pathname === "/" || location.pathname === "/index.html") return;
  const name = /\.github\.io$/i.test(location.hostname) ? location.hostname : "username.github.io";
  window.stop();
  document.documentElement.innerHTML = "<body style='margin:15vh auto;padding:0 24px;max-width:520px;background:#101110;color:#e9ece6;font:17px/1.6 system-ui,sans-serif'><h1 style='font-size:26px'>One more step</h1><p></p></body>";
  document.querySelector("p").textContent = `This site needs to be at the top of its address. On GitHub, rename this repository to ${name}, or connect a custom domain.`;
}

const SKIP = /^public\/(blocked(-[a-z]+)?|test-lumin)\.html$/;
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "public"], { cwd: sourceRoot, encoding: "utf8" })
  .split("\0")
  .filter(file => file && !SKIP.test(file));
for (const file of files) {
  const source = path.join(sourceRoot, file);
  const name = file.slice("public/".length);
  if (!/\.(js|css|html)$/.test(file)) {
    await write(name, await fs.readFile(source));
    continue;
  }
  let text = await fs.readFile(source, "utf8");
  if (name === "index.html") text = text.replace("<head>", () => `<head>\n<script>(${checkLocation})();</script>`);
  if (name === "updates.js") text = text.replace("__NIGHTSHIFT_VERSION__", version);
  text = text.replace('<script src="/wisp-config.js">', '<script src="/config.js"></script>$&');
  await write(name, await transformFile(name, text));
}

const runtime = {
  scram: [scramjetPath, ["scramjet.js", "scramjet.wasm"]],
  controller: [packageDist("@mercuryworkshop/scramjet-controller"), ["controller.api.js", "controller.inject.js", "controller.sw.js"]],
  epoxy: [packageDist("@mercuryworkshop/epoxy-transport"), ["index.js"]],
  libcurl: [packageDist("@mercuryworkshop/libcurl-transport"), ["index.js"]],
};
for (const [folder, [from, names]] of Object.entries(runtime)) {
  for (const name of names) await write(`${folder}/${name}`, await fs.readFile(path.join(from, name)));
}

for (const [name, content] of pluginFiles) await write(name, content);
for (const name of ["README.md", "config.js", "vercel.json", "render.yaml"]) await write(name, await fs.readFile(path.join(sourceRoot, "static", name)));
await write(".nojekyll", "");
await write("version.json", `${JSON.stringify({ version, importantVersion })}\n`);
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: sourceRoot, encoding: "utf8" });
await write("SOURCE_COMMIT.txt", commit);
console.log(`Built NightShift Static Edition from ${commit.trim()} into ${output}`);
