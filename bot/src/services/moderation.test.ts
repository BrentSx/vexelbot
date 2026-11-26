import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { caseSummary, recordCase } from "./moderation.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

// No live Vexel credentials or running API are needed for this: fetch itself
// is mocked, exercising the request-building and response-parsing logic.
test("recordCase sends the expected payload and returns the parsed case", async () => {
  let capturedUrl = "";
  let capturedBody: unknown;

  global.fetch = (async (url: string, init?: RequestInit) => {
    capturedUrl = String(url);
    capturedBody = JSON.parse(init?.body as string);
    return new Response(
      JSON.stringify({
        id: 1,
        guild_id: 10,
        case_number: 3,
        user_id: 20,
        moderator_id: 30,
        action: "warn",
        reason: "spam",
        duration_seconds: null,
        active: true,
        created_at: "2026-01-01T00:00:00Z",
      }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const result = await recordCase({
    guildId: "10",
    userId: "20",
    moderatorId: "30",
    action: "warn",
    reason: "spam",
  });

  assert.ok(capturedUrl.endsWith("/moderation/cases"));
  assert.deepEqual(capturedBody, {
    guild_id: 10,
    user_id: 20,
    moderator_id: 30,
    action: "warn",
    reason: "spam",
    duration_seconds: null,
  });
  assert.equal(result.case_number, 3);
});

test("caseSummary formats a case with and without a reason", () => {
  const base = {
    id: 1,
    guild_id: 10,
    case_number: 5,
    user_id: 20,
    moderator_id: 30,
    action: "kick" as const,
    reason: null,
    duration_seconds: null,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
  };

  assert.equal(caseSummary(base, "Kick", "user#0001"), "**Case #5** — Kick\nTarget: user#0001");
  assert.equal(
    caseSummary({ ...base, reason: "spam" }, "Kick", "user#0001", "spam"),
    "**Case #5** — Kick\nTarget: user#0001\nReason: spam"
  );
});
