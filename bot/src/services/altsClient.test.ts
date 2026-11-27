import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { getStock } from "./altsClient.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test("getStock reads from a nested 'stock' field when present", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ status: "ok", stock: { email_pass: 42, email_pass_token: 0 } }), {
      status: 200,
    })) as typeof fetch;

  const levels = await getStock();
  assert.deepEqual(levels, { email_pass: 42, email_pass_token: 0 });
});

test("getStock falls back to a flat object and drops the 'status' field", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ status: "ok", email_pass: 5 }), { status: 200 })) as typeof fetch;

  const levels = await getStock();
  assert.deepEqual(levels, { email_pass: 5 });
});

test("getStock throws on a non-OK response", async () => {
  global.fetch = (async () => new Response("", { status: 500 })) as typeof fetch;

  await assert.rejects(() => getStock());
});
