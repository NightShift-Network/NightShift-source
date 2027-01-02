import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";

const source = await fs.readFile(new URL("../public/wisp-connect.js", import.meta.url), "utf8");

// Runs the connect window on a stand-in page. Waiting takes no real time.
function load({ url, answers }) {
  let now = 1_000_000;
  let tries = 0;
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) {
      const listeners = {};
      elements.set(selector, {
        hidden: false, disabled: false, textContent: "", value: "", open: false, clicks: 0, listeners,
        setAttribute() {}, focus() {}, append() {},
        addEventListener(type, listener) { (listeners[type] ||= []).push(listener); },
        emit(type) { return Promise.all((listeners[type] || []).map(listener => listener({ preventDefault() {} }))); },
        click() { this.clicks++; return this.emit("click"); },
        querySelector: element,
        showModal() { this.open = true; },
        close() { this.open = false; void this.emit("close"); },
      });
    }
    return elements.get(selector);
  };
  const wisp = {
    isStatic: true, preset: "", pending: "", current: () => url, redacted: value => value, normalize: value => value, save() {},
    async test() {
      now += 1000;
      if (!answers(++tries)) throw new Error("No answer.");
    },
  };
  const window = { NightShiftWisp: wisp };
  vm.runInNewContext(source, {
    window, URL, location: { reload() {} },
    document: { createElement: () => element("dialog"), body: element("body"), querySelector: element },
    Date: { now: () => now },
    setTimeout: (callback, ms) => { now += ms; setImmediate(callback); },
  });
  return { connect: window.NightShiftConnect, element, tries: () => tries };
}

const settle = async () => { for (let i = 0; i < 300; i++) await new Promise(resolve => setImmediate(resolve)); };
const RENDER = "wss://mine.onrender.com/key/";

test("a sleeping Render server gets a notice, then the page opens by itself", async () => {
  let awake = false;
  const page = load({ url: RENDER, answers: () => awake });
  assert.equal(page.connect.beforeOpening(), true);
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.element("dialog").open, true);
  assert.match(page.element("#wisp-title").textContent, /Waking up/);
  assert.match(page.element("#wisp-text").textContent, /about a minute/);
  awake = true;
  await settle();
  assert.equal(page.element("dialog").open, false);
  assert.equal(page.element("#reload").clicks, 1);
});

test("a Render server that never wakes is reported as unreachable", async () => {
  const page = load({ url: RENDER, answers: () => false });
  page.connect.beforeOpening();
  await settle();
  assert.match(page.element("#wisp-title").textContent, /Can't reach/);
  assert.equal(page.element("#wisp-submit").hidden, false);
  assert.equal(page.element("#reload").clicks, 0);
});

test("closing the notice stops waiting", async () => {
  const page = load({ url: RENDER, answers: () => false });
  page.connect.beforeOpening();
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  await page.element("#wisp-cancel").click();
  const tries = page.tries();
  await settle();
  assert.ok(page.tries() <= tries + 1);
  assert.equal(page.element("dialog").open, false);
});

test("connecting to a sleeping Render server waits for it", async () => {
  const page = load({ url: "", answers: tries => tries === 4 });
  page.element("#wisp-input").value = RENDER;
  await page.element("dialog").emit("submit");
  assert.equal(page.tries(), 4);
  assert.equal(page.element("dialog").open, false);
});

test("other servers are reported right away", async () => {
  const page = load({ url: "wss://wisp.example.com/key/", answers: () => false });
  page.connect.beforeOpening();
  await settle();
  assert.equal(page.tries(), 1);
  assert.match(page.element("#wisp-title").textContent, /Can't reach/);
});
