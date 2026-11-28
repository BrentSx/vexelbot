import assert from "node:assert/strict";
import { test } from "node:test";

import { KeyedMutex } from "./keyedMutex.js";

test("KeyedMutex: serializes calls on the same key", async () => {
  const mutex = new KeyedMutex();
  const order: number[] = [];

  const slow = mutex.run("guild-1", async () => {
    await new Promise((r) => setTimeout(r, 20));
    order.push(1);
  });
  const fast = mutex.run("guild-1", async () => {
    order.push(2);
  });

  await Promise.all([slow, fast]);
  // Even though the second task has no delay, it must wait for the first.
  assert.deepEqual(order, [1, 2]);
});

test("KeyedMutex: different keys run independently", async () => {
  const mutex = new KeyedMutex();
  const order: string[] = [];

  const a = mutex.run("guild-a", async () => {
    await new Promise((r) => setTimeout(r, 20));
    order.push("a");
  });
  const b = mutex.run("guild-b", async () => {
    order.push("b");
  });

  await Promise.all([a, b]);
  // "b" on a different key isn't blocked by "a"'s delay.
  assert.deepEqual(order, ["b", "a"]);
});

test("KeyedMutex: a rejected task doesn't break the queue for later tasks", async () => {
  const mutex = new KeyedMutex();

  await assert.rejects(mutex.run("guild-1", async () => {
    throw new Error("boom");
  }));

  const result = await mutex.run("guild-1", async () => "ok");
  assert.equal(result, "ok");
});
