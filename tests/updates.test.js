import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/updates.js", import.meta.url), "utf8");
const DAY = 24 * 60 * 60 * 1000;

async function load({ own = "1.2.0", remote = { version: "1.2.0", importantVersion: "1.0.0" }, isStatic = true, hostname = "copy.example", saved, blockedStorage = false, fails = false } = {}) {
  const store = new Map(saved ? [["nightshift-update", typeof saved === "string" ? saved : JSON.stringify(saved)]] : []);
  const requests = [];
  const blocked = () => { throw new Error("storage is blocked"); };
  const window = {
    NightShiftWisp: { isStatic },
    location: { hostname },
    localStorage: blockedStorage ? { getItem: blocked, setItem: blocked } : { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (fails) throw new Error("offline");
      return { ok: true, json: async () => remote };
    },
  };
  vm.runInNewContext(source.replace("__NIGHTSHIFT_VERSION__", own), { window, AbortSignal });
  const updates = window.NightShiftUpdates;
  await updates.ready;
  return { updates, requests, saved: () => JSON.parse(store.get("nightshift-update") ?? "null") };
}
const state = async options => (await load(options)).updates.status().state;

test("versions are compared as numbers", async () => {
  const against = version => ({ version, importantVersion: "1.0.0" });
  assert.equal(await state({ own: "1.9.0", remote: against("1.10.0") }), "outdated");
  assert.equal(await state({ own: "1.10.0", remote: against("1.9.9") }), "current");
  assert.equal(await state({ own: "1.2.0", remote: against("1.2.0") }), "current");
  assert.equal(await state({ own: "1.9.9", remote: against("2.0.0") }), "outdated");
});

test("only static copies check", async () => {
  for (const options of [{ isStatic: false }, { hostname: "nightshift-network.github.io" }, { own: "__NIGHTSHIFT_VERSION__" }]) {
    const { updates, requests } = await load({ ...options, remote: { version: "9.0.0", importantVersion: "9.0.0" } });
    assert.equal(updates.status().state, "off");
    assert.equal(updates.status().important, false);
    assert.equal(requests.length, 0);
  }
});

test("it asks at most once a day, even after a failure", async () => {
  const failed = await load({ fails: true });
  assert.equal(failed.requests.length, 1);
  assert.equal(failed.updates.status().state, "unknown");
  assert.equal((await load({ saved: failed.saved() })).requests.length, 0);
  assert.equal((await load({ saved: { checkedAt: Date.now() - DAY - 1 } })).requests.length, 1);
  assert.equal((await load({ saved: { checkedAt: Date.now() + DAY } })).requests.length, 1, "a clock that was wrong");
  assert.equal((await load({ blockedStorage: true })).requests.length, 0);
});

test("the request carries no cookies or page address", async () => {
  const { requests: [{ url, options }] } = await load();
  assert.equal(new URL(url).search, "");
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
});

test("everyone is told only about important updates, until they dismiss it", async () => {
  const important = async options => (await load(options)).updates.status().important;
  assert.equal(await important({ remote: { version: "1.3.0", importantVersion: "1.2.0" } }), false);
  assert.equal(await important({ remote: { version: "1.5.0", importantVersion: "1.3.0" } }), true);
  const first = await load({ remote: { version: "1.3.0", importantVersion: "1.3.0" } });
  first.updates.dismiss();
  assert.equal(first.updates.status().important, false);
  assert.equal(first.updates.status().state, "outdated");
  const later = { ...first.saved(), checkedAt: 0 };
  assert.equal(await important({ saved: later, remote: { version: "1.4.0", importantVersion: "1.3.0" } }), false);
  assert.equal(await important({ saved: later, remote: { version: "1.5.0", importantVersion: "1.5.0" } }), true);
  assert.equal(await important({ own: "1.3.0", saved: { version: "1.3.0", importantVersion: "1.3.0", checkedAt: Date.now() } }), false, "after updating");
});

test("damaged answers are ignored", async () => {
  for (const remote of [null, {}, { version: "<b>9</b>", importantVersion: "9.0.0" }, { version: "9.0.0" }, { version: 9, importantVersion: 9 }]) assert.equal(await state({ remote }), "unknown");
  for (const saved of ["{", "null", "[]", "7"]) assert.equal(await state({ saved }), "current");
});

// Runs setup.sh's own functions, with curl replaced.
function setup(own, reply) {
  const script = readFileSync(new URL("../setup.sh", import.meta.url), "utf8");
  const functions = script.match(/^read_version\(\) \{\n[\s\S]*?^\}\n|^report_update\(\) \{\n[\s\S]*?^\}\n/gm);
  assert.equal(functions?.length, 2);
  const code = `set -Eeuo pipefail\nSCRIPT_DIR="$(mktemp -d)"\ntrap 'rm -rf "$SCRIPT_DIR"' EXIT\nprintf '%s' "$OWN" > "$SCRIPT_DIR/package.json"\ncurl() { ${reply === null ? "return 28" : "printf '%s' \"$REPLY_TEXT\""}; }\n${functions.join("")}report_update\necho done`;
  const { status, stdout, stderr } = spawnSync("bash", ["-c", code], { encoding: "utf8", env: { ...process.env, OWN: own, REPLY_TEXT: reply ?? "" } });
  assert.equal(status, 0, stderr);
  assert.equal(stdout, "done\n");
  return stderr;
}
const pack = (version, importantVersion = "1.0.0") => JSON.stringify({ name: "nightshift-proxy", version, importantVersion, dependencies: { version: "99.0.0" } }, null, 2);

test("setup.sh tells the owner about a newer version", () => {
  assert.match(setup(pack("1.9.0"), pack("1.10.0")), /1\.10\.0.*1\.9\.0[\s\S]*--update/);
  assert.doesNotMatch(setup(pack("1.9.0"), pack("1.10.0")), /important/i);
  assert.match(setup(pack("1.9.0"), pack("1.10.0", "1.10.0")), /important/i);
});

test("setup.sh says nothing when up to date, offline or confused", () => {
  for (const [own, reply] of [[pack("1.10.0"), pack("1.10.0")], [pack("1.10.0"), pack("1.9.0")], [pack("1.0.0"), null], [pack("1.0.0"), "404: Not Found"], ["{}", pack("1.1.0")], [pack("1.0.0"), pack("9$(id)")]]) assert.equal(setup(own, reply), "");
});
