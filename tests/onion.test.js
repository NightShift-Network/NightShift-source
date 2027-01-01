import test from "node:test";
import assert from "node:assert/strict";
import { createOnionDnsMethod } from "../onion.js";

test(".onion names never reach DNS, and other names do", async () => {
  const asked = [];
  const method = createOnionDnsMethod(async name => { asked.push(name); return "9.9.9.9"; });
  assert.equal(await method("abc.onion."), "abc.onion");
  assert.equal(await method("ABC.ONION"), "ABC.ONION");
  assert.equal(await method("example.com"), "9.9.9.9");
  assert.deepEqual(asked, ["example.com"]);
});
