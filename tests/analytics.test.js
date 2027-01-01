import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/analytics.js", import.meta.url), "utf8");

function load({ owner = true, navigator = {}, saved, blockedStorage = false } = {}) {
  const store = new Map(saved ? [["nightshift-analytics", saved]] : []);
  const scripts = [];
  const blocked = () => { throw new Error("storage is blocked"); };
  const window = {
    navigator,
    localStorage: blockedStorage ? { getItem: blocked, setItem: blocked } : { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    document: { createElement: () => ({ dataset: {} }), head: { append: script => scripts.push(script.src) } },
  };
  window.window = window;
  if (owner !== null) window.NIGHTSHIFT_ANALYTICS = owner;
  vm.runInNewContext(source, window);
  return { analytics: window.NightShiftAnalytics, scripts };
}

test("stats load once the owner has turned them on", () => {
  const { analytics, scripts } = load();
  assert.equal(analytics.state(), "on");
  assert.deepEqual(scripts, ["https://umami.palmtree.technology/script.js"]);
});

test("stats stay off unless the owner has turned them on", () => {
  for (const owner of [null, false, "", "off", "true", 1]) {
    const { analytics, scripts } = load({ owner, saved: "on" });
    assert.equal(analytics.state(), "owner");
    assert.deepEqual(scripts, []);
  }
});

test("the script never loads when anyone has turned it off", () => {
  const cases = {
    owner: { owner: false, saved: "on" },
    browser: { navigator: { globalPrivacyControl: true }, saved: "on" },
    off: { saved: "off" },
    storage: { blockedStorage: true },
  };
  for (const [state, options] of Object.entries(cases)) {
    const { analytics, scripts } = load(options);
    assert.equal(analytics.state(), state);
    assert.deepEqual(scripts, [], state);
  }
  assert.equal(load({ navigator: { doNotTrack: "1" } }).analytics.state(), "browser");
  assert.equal(load({ navigator: { doNotTrack: "0" } }).analytics.state(), "on");
});

test("turning it off needs a reload, and turning it on loads it once", () => {
  assert.equal(load().analytics.set(false), true);
  const { analytics, scripts } = load({ saved: "off" });
  assert.equal(analytics.set(false), false);
  assert.equal(analytics.set(true), false);
  analytics.set(true);
  assert.equal(scripts.length, 1);
  const owned = load({ owner: false });
  assert.equal(owned.analytics.set(true), false);
  assert.equal(owned.scripts.length, 0);
});
