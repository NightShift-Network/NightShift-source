import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const build = (...args) => spawnSync(process.execPath, [path.join(root, "scripts/build-static.mjs"), ...args], { encoding: "utf8" });
let site;
let store;

before(async () => {
  site = await fs.mkdtemp(path.join(os.tmpdir(), "nightshift-static-"));
  store = await fs.mkdtemp(path.join(os.tmpdir(), "nightshift-store-"));
  await fs.writeFile(path.join(store, "plugin.json"), JSON.stringify({ name: "Store", plugins: ["hello", "search-suggestions"] }));
  for (const id of ["hello", "search-suggestions"]) {
    await fs.mkdir(path.join(store, id));
    await fs.writeFile(path.join(store, id, "plugin.json"), JSON.stringify({ id, name: id, script: "plugin.js", styles: ["plugin.css"] }));
    await fs.writeFile(path.join(store, id, "plugin.js"), "window.hello = 1;");
    await fs.writeFile(path.join(store, id, "plugin.css"), "a{color:red}");
  }
  // A leftover from an older build must go; the repository itself must stay.
  await fs.mkdir(path.join(site, ".git"));
  await fs.writeFile(path.join(site, ".git/HEAD"), "keep");
  await fs.writeFile(path.join(site, "old.js"), "stale");
  for (const name of ["SOURCE_COMMIT.txt", ".nojekyll", "config.js"]) await fs.writeFile(path.join(site, name), "older build");
  const result = build(site, "--plugins", store);
  assert.equal(result.status, 0, result.stderr);
});
after(() => Promise.all([site, store].map(dir => fs.rm(dir, { recursive: true, force: true }))));

const read = file => fs.readFile(path.join(site, file), "utf8");
const exists = file => fs.access(path.join(site, file)).then(() => true, () => false);

test("every file the site loads is there", async () => {
  const wanted = ["index.html", "entertainment.html", "404.html", "app.js", "easter-eggs.js", "sw.js", "style.css", "config.js", "analytics.js", "wisp-config.js", "wisp-connect.js", "updates.js", "version.json",
    "scram/scramjet.js", "scram/scramjet.wasm", "controller/controller.api.js", "controller/controller.inject.js", "controller/controller.sw.js",
    "epoxy/index.js", "libcurl/index.js", ".nojekyll", "vercel.json", "render.yaml", "README.md", "SOURCE_COMMIT.txt", ".git/HEAD"];
  for (const file of wanted) assert.ok(await exists(file), file);
  for (const page of ["index.html", "entertainment.html", "404.html"]) {
    for (const [, url] of (await read(page)).matchAll(/(?:src|href)="?(\/[^"\s>/][^"\s>]*)/g)) assert.ok(await exists(url), `${page}: ${url}`);
  }
});

test("plugins are listed ahead of time, without the one that needs a server", async () => {
  const plugins = JSON.parse(await read("plugins/index.json"));
  assert.deepEqual(plugins.map(plugin => plugin.id), ["hello"]);
  for (const url of [plugins[0].script, ...plugins[0].styles]) assert.ok(await exists(url), url);
  assert.ok(!await exists("plugins/official/search-suggestions"));
});

test("server-only and stale files are left out", async () => {
  const files = await fs.readdir(site, { recursive: true });
  const unwanted = files.filter(file => /(^|\/)(blocked.*\.html|test-lumin\.html|\.env.*|server\.js|auth\.js|old\.js|package\.json)$|\.map$/.test(file));
  assert.deepEqual(unwanted, []);
});

test("settings load before anything that depends on them", async () => {
  assert.match(await read("config.js"), /window\.NIGHTSHIFT_ANALYTICS = false;/);
  assert.match(await read("config.js"), /window\.NIGHTSHIFT_STATIC = \{\s*wisp: "",?\s*\};/);
  for (const page of ["index.html", "entertainment.html"]) {
    const html = await read(page);
    const [config, wisp, analytics] = ["/config.js", "/wisp-config.js", "/analytics.js"].map(text => html.indexOf(text));
    assert.ok(config > 0 && config < wisp, page);
    if (page === "index.html") assert.ok(wisp < analytics, page);
    assert.doesNotMatch(html, /umami/, page); // only analytics.js may load it
  }
});

test("a copy knows its own version", async () => {
  const { version, importantVersion } = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
  assert.deepEqual(JSON.parse(await read("version.json")), { version, importantVersion });
  const window = { NightShiftWisp: { isStatic: true }, location: { hostname: "nightshift-network.github.io" } };
  vm.runInNewContext(await read("updates.js"), { window });
  assert.equal(window.NightShiftUpdates.status().version, version);
});

test("it refuses to overwrite the source", () => {
  for (const output of [root, path.join(root, "public"), path.dirname(path.resolve(root))]) {
    const result = build(output, "--plugins", store);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /separate output/);
  }
});

test("it refuses to clear a folder it did not make", async () => {
  const result = build(store, "--plugins", store);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /has other files/);
  assert.ok((await fs.readdir(store)).includes("plugin.json"));
});

test("it refuses to clear a NightShift-proxy checkout", async t => {
  const proxy = await fs.mkdtemp(path.join(os.tmpdir(), "nightshift-proxy-"));
  t.after(() => fs.rm(proxy, { recursive: true, force: true }));
  for (const name of ["SOURCE_COMMIT.txt", "server.js", ".env"]) await fs.writeFile(path.join(proxy, name), "keep");
  assert.match(build(proxy, "--plugins", store).stderr, /has other files/);
  assert.deepEqual((await fs.readdir(proxy)).sort(), [".env", "SOURCE_COMMIT.txt", "server.js"]);
});

test("a wrong plugins folder leaves the earlier build alone", async () => {
  assert.notEqual(build(site, "--plugins", path.join(store, "missing")).status, 0);
  assert.ok(await exists("index.html"));
});
