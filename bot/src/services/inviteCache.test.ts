import assert from "node:assert/strict";
import { test } from "node:test";

import { findIncrementedCode, getGuildInvitesSnapshot, removeCachedInvite, setGuildInvites, upsertCachedInvite } from "./inviteCache.js";

test("findIncrementedCode finds the code whose uses went up", () => {
  const before = new Map([["abc", 1], ["def", 5]]);
  const current = [{ code: "abc", uses: 1 }, { code: "def", uses: 6 }];
  assert.equal(findIncrementedCode(before, current), "def");
});

test("findIncrementedCode returns null when nothing increased", () => {
  const before = new Map([["abc", 1]]);
  const current = [{ code: "abc", uses: 1 }];
  assert.equal(findIncrementedCode(before, current), null);
});

test("findIncrementedCode treats a brand new code (no prior entry) as starting from 0", () => {
  const before = new Map<string, number>();
  const current = [{ code: "new", uses: 1 }];
  assert.equal(findIncrementedCode(before, current), "new");
});

test("setGuildInvites/getGuildInvitesSnapshot round-trip and don't share mutable state", () => {
  setGuildInvites("g1", new Map([["a", 1]]));
  const snap = getGuildInvitesSnapshot("g1");
  snap.set("a", 999); // mutating the returned snapshot must not affect the cache
  assert.deepEqual(getGuildInvitesSnapshot("g1"), new Map([["a", 1]]));
});

test("upsertCachedInvite adds/updates and removeCachedInvite removes", () => {
  setGuildInvites("g2", new Map());
  upsertCachedInvite("g2", "x", 3);
  assert.deepEqual(getGuildInvitesSnapshot("g2"), new Map([["x", 3]]));

  upsertCachedInvite("g2", "x", 4);
  assert.deepEqual(getGuildInvitesSnapshot("g2"), new Map([["x", 4]]));

  removeCachedInvite("g2", "x");
  assert.deepEqual(getGuildInvitesSnapshot("g2"), new Map());
});
