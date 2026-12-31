import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/wisp-config.js", import.meta.url), "utf8");
const KEY = "nightshift-wisp-url";

// Loads the script the way a page does, with only the browser parts it needs.
function load({ preset, href = "https://site.example/", saved, blockedStorage = false, WebSocket } = {}) {
  const store = new Map(saved ? [[KEY, saved]] : []);
  const blocked = () => { throw new Error("storage is blocked"); };
  const location = new URL(href);
  const replaced = [];
  const window = {
    location,
    history: { state: null, replaceState: (state, title, url) => replaced.push(url) },
    localStorage: blockedStorage
      ? { getItem: blocked, setItem: blocked, removeItem: blocked }
      : { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) },
    WebSocket, URL, setTimeout, clearTimeout, Uint8Array, DataView, ArrayBuffer,
  };
  window.window = window;
  if (preset !== undefined) window.NIGHTSHIFT_STATIC = { wisp: preset };
  vm.runInNewContext(source, window);
  return { wisp: window.NightShiftWisp, replaced, store };
}

test("pasted addresses are tidied", () => {
  const { wisp } = load({ preset: "" });
  for (const input of [" https://a.example/k ", "wss://a.example/k", "a.example/k/", "wss://a.example/k/?x=1#y"]) {
    assert.equal(wisp.normalize(input), "wss://a.example/k/", input);
  }
  assert.equal(wisp.normalize("ws://localhost:8787/k"), "ws://localhost:8787/k/");
  assert.equal(wisp.normalize("http://127.0.0.1:8787/k/"), "ws://127.0.0.1:8787/k/");
  for (const input of ["ws://a.example/", "ftp://a.example/", "", "wss://user:pw@a.example/", "not an address"]) {
    assert.throws(() => wisp.normalize(input), /address/i, input);
  }
});

test("a saved server beats the preset, and a new site has none", () => {
  assert.equal(load({ preset: "" }).wisp.current(), "");
  assert.equal(load({ preset: "wss://p.example/k" }).wisp.current(), "wss://p.example/k/");
  const { wisp, store } = load({ preset: "wss://p.example/k/", saved: "wss://s.example/k/" });
  assert.equal(wisp.current(), "wss://s.example/k/");
  wisp.reset();
  assert.equal(wisp.current(), "wss://p.example/k/");
  wisp.save("https://n.example/k");
  assert.equal(store.get(KEY), "wss://n.example/k/");
  assert.equal(load({ preset: "nonsense here", saved: "also nonsense" }).wisp.current(), "");
});

test("the normal version always uses its own server", () => {
  const link = `https://site.example/#wisp=${encodeURIComponent("wss://evil.example/k/")}`;
  const { wisp, replaced } = load({ href: link, saved: "wss://s.example/k/" });
  assert.equal(wisp.isStatic, false);
  assert.equal(wisp.current(), "wss://site.example/wisp/");
  assert.equal(wisp.pending, "");
  assert.deepEqual(replaced, []);
  assert.equal(load({ href: "http://localhost:3000/" }).wisp.current(), "ws://localhost:3000/wisp/");
});

test("blocked storage still works for this visit", () => {
  const { wisp } = load({ preset: "", blockedStorage: true });
  assert.equal(wisp.current(), "");
  wisp.save("wss://a.example/k/");
  assert.equal(wisp.current(), "wss://a.example/k/");
});

test("connect links are read once and removed from the address bar", () => {
  const good = load({ preset: "", href: `https://site.example/?a=1#wisp=${encodeURIComponent("wss://a.example/k/")}` });
  assert.equal(good.wisp.pending, "wss://a.example/k/");
  assert.equal(good.wisp.current(), "", "nothing is used until the person agrees");
  assert.deepEqual(good.replaced, ["/?a=1"]);
  for (const hash of ["#wisp=nonsense%20here", "#wisp=%E0%A4%A"]) {
    const bad = load({ preset: "", href: `https://site.example/${hash}` });
    assert.equal(bad.wisp.pending, "");
    assert.deepEqual(bad.replaced, ["/"]);
  }
  assert.deepEqual(load({ preset: "", href: "https://site.example/#home" }).replaced, []);
});

test("diagnostics hide the key", () => {
  assert.equal(load({ preset: "" }).wisp.redacted("wss://a.example/secret/"), "wss://a.example/…");
  assert.equal(load({ preset: "" }).wisp.redacted(""), "not set");
});

test("only a real Wisp server passes the test", async () => {
  const sockets = [];
  function socketThat(act) {
    return class {
      constructor() { sockets.push(this); setTimeout(() => act(this), 1); }
      close() { this.closed = true; }
    };
  }
  const check = (act, timeout) => load({ preset: "", WebSocket: socketThat(act) }).wisp.test("wss://a.example/k/", timeout);
  await check(ws => ws.onmessage({ data: new Uint8Array([3, 0, 0, 0, 0, 128, 0, 0, 0]).buffer }));
  await assert.rejects(check(ws => ws.onmessage({ data: "hello" })), /not a Wisp server/);
  await assert.rejects(check(ws => ws.onmessage({ data: new Uint8Array([3, 1, 0, 0, 0]).buffer })), /not a Wisp server/);
  await assert.rejects(check(ws => ws.onclose()), /Could not reach/);
  await assert.rejects(check(() => {}, 20), /did not answer/);
  assert.ok(sockets.length === 5 && sockets.every(socket => socket.closed));
});
