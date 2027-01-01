import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = file => readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
const window = {};
const store = new Map();
const localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
vm.runInNewContext(read("easter-eggs.js"), { window, localStorage });
const { moonPhase, moonPath, lateLine, sevenClicks, skyEvent, discover } = window.NightShiftEasterEggs;

test("the moon matches known dates", () => {
  const known = [
    ["2024-04-08T18:21Z", 0, "New moon"], // solar eclipse
    ["2026-08-12T17:37Z", 0, "New moon"], // solar eclipse
    ["2024-01-18T03:53Z", 90, "First quarter"],
    ["2025-09-07T18:09Z", 180, "Full moon"], // lunar eclipse
    ["2026-03-03T11:38Z", 180, "Full moon"], // lunar eclipse
  ];
  for (const [date, angle, name] of known) {
    const phase = moonPhase(Date.parse(date));
    const off = Math.abs(((phase.angle - angle + 540) % 360) - 180);
    assert.ok(off < 1, `${date} is ${off} degrees off`);
    assert.equal(phase.name, name, date);
  }
});

test("phases run in order and the next full moon is found", () => {
  const start = Date.parse("2024-04-08T18:21Z");
  const seen = [];
  for (let day = 0; day < 29; day++) {
    const { name } = moonPhase(start + day * 86_400_000);
    if (seen.at(-1) !== name) seen.push(name);
  }
  assert.deepEqual(seen, ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"]);
  const { nextFull } = moonPhase(Date.parse("2026-02-20T00:00Z"));
  assert.ok(Math.abs(nextFull - Date.parse("2026-03-03T11:38Z")) < 3 * 3_600_000, new Date(nextFull).toISOString());
});

test("the lit side is right when waxing and left when waning", () => {
  assert.equal(moonPath(45), "M100 10A90 90 0 0 1 100 190A63.64 90 0 0 0 100 10Z");
  assert.equal(moonPath(135), "M100 10A90 90 0 0 1 100 190A63.64 90 0 0 1 100 10Z");
  assert.equal(moonPath(225), "M100 10A90 90 0 0 0 100 190A63.64 90 0 0 0 100 10Z");
  assert.equal(moonPath(315), "M100 10A90 90 0 0 0 100 190A63.64 90 0 0 1 100 10Z");
});

test("late lines only show from midnight to 5 AM, and not every time", () => {
  for (const hour of [0, 4]) assert.ok(lateLine(hour, () => 0));
  for (const hour of [5, 12, 23]) assert.equal(lateLine(hour, () => 0), "");
  assert.equal(lateLine(2, () => 0.9), "");
});

test("it takes seven quick clicks", () => {
  let done = 0;
  const click = sevenClicks(() => done++);
  for (let index = 0; index < 6; index++) click(index * 300);
  assert.equal(done, 0);
  click(1800);
  assert.equal(done, 1);
  for (let index = 0; index < 20; index++) click(10_000 + index * 1500);
  assert.equal(done, 1);
});

test("special nights", () => {
  const kind = (year, month, day) => skyEvent(new Date(year, month - 1, day, 22))?.kind;
  assert.equal(kind(2026, 12, 31), "fireworks");
  assert.equal(kind(2027, 1, 1), "fireworks");
  assert.equal(kind(2027, 1, 2), undefined);
  assert.equal(kind(2026, 8, 12), "meteors");
  assert.equal(kind(2026, 12, 14), "meteors");
  assert.equal(kind(2026, 3, 3), "full-moon");
  assert.equal(kind(2026, 3, 12), undefined);
});

test("each secret is announced once, and damaged data is ignored", () => {
  store.set("nightshift-secrets", "{broken");
  assert.match(discover("moon"), /^Secret 1 of 5 found/);
  assert.equal(discover("moon"), "");
  assert.match(discover("wish"), /^Secret 2 of 5 found/);
  store.set("nightshift-secrets", '["nope","moon"]');
  assert.match(discover("stars"), /^Secret 2 of 5 found/);
});

test("the secret pages stay secret", () => {
  assert.doesNotMatch(read("index.html"), /nightshift:\/\/(moon|secrets)/);
  const [, listed] = read("app.js").match(/const INTERNAL_PAGES = \[(.*)\];/);
  assert.doesNotMatch(listed, /moon|secrets/);
});
