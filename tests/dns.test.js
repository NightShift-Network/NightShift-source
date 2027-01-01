import test from "node:test";
import assert from "node:assert/strict";
import { createDns } from "../dns.js";

// Answers like a DNS over HTTPS server. Each reply is a function or an Error.
function fakeFetch(reply) {
  const asked = [];
  const fetch = async (url, options) => {
    const { origin, searchParams } = new URL(url);
    asked.push(`${origin} ${searchParams.get("type")} ${searchParams.get("name")}`);
    assert.equal(options.headers.accept, "application/dns-json");
    const result = reply(origin, searchParams.get("type"));
    if (result instanceof Error) throw result;
    return new Response(typeof result === "string" ? result : JSON.stringify(result));
  };
  return { asked, fetch };
}
const answer = (type, data) => ({ Status: 0, Answer: [{ type: 5, data: "alias.example." }, { type, data }] });

test("lookups are encrypted by default and skip aliases", async () => {
  const { asked, fetch } = fakeFetch(() => answer(1, "93.184.216.34"));
  for (const setting of [undefined, "", " "]) {
    assert.equal(await createDns(setting, { fetch }).lookup("example.com"), "93.184.216.34");
  }
  assert.deepEqual(new Set(asked), new Set(["https://1.1.1.1 A example.com"]));
});

test("a name with only IPv6 works", async () => {
  const { fetch } = fakeFetch((origin, type) => type === "AAAA" ? answer(28, "2606:4700::1") : { Status: 0 });
  assert.equal(await createDns("", { fetch }).lookup("six.example"), "2606:4700::1");
});

test("the second server takes over and is then tried first", async () => {
  const { asked, fetch } = fakeFetch(origin => origin === "https://1.1.1.1" ? new Error("blocked") : answer(1, "9.9.9.9"));
  const dns = createDns("", { fetch });
  await dns.lookup("a.example");
  await dns.lookup("b.example");
  assert.deepEqual(asked, ["https://1.1.1.1 A a.example", "https://1.0.0.1 A a.example", "https://1.0.0.1 A b.example"]);
  assert.equal(dns.problem, "");
});

test("blocked encrypted DNS fails with an explanation and recovers", async () => {
  let blocked = true;
  const seen = [];
  const { fetch } = fakeFetch(() => blocked ? new Error("blocked") : answer(1, "9.9.9.9"));
  const dns = createDns("", { fetch, onChange: text => seen.push(text) });
  await assert.rejects(dns.lookup("a.example"), /Encrypted DNS/);
  await assert.rejects(dns.lookup("a.example"));
  assert.match(dns.problem, /WISP_DNS_SERVERS/);
  blocked = false;
  await dns.lookup("a.example");
  assert.equal(dns.problem, "");
  assert.equal(seen.length, 2);
});

test("a block page instead of an answer counts as blocked", async () => {
  const { fetch } = fakeFetch(() => "<html>Blocked</html>");
  const dns = createDns("", { fetch });
  await assert.rejects(dns.lookup("a.example"));
  assert.match(dns.problem, /Encrypted DNS/);
});

test("a missing or broken site is not reported as blocked DNS", async () => {
  for (const Status of [3, 2, 0]) {
    const { fetch } = fakeFetch(() => ({ Status }));
    const dns = createDns("", { fetch });
    await assert.rejects(dns.lookup("missing.example"), /missing\.example/);
    assert.equal(dns.problem, "");
  }
});

test("regular DNS is used only when asked for", () => {
  assert.equal(createDns("").encrypted, true);
  assert.equal(createDns("https://dns.google/resolve").encrypted, true);
  assert.equal(createDns("1.1.1.1, 1.0.0.1").encrypted, false);
  for (const setting of ["https://1.1.1.1/dns-query,1.1.1.1", "cloudflare", "http://1.1.1.1/dns-query", "https://"]) {
    assert.throws(() => createDns(setting), /WISP_DNS_SERVERS/, setting);
  }
});
