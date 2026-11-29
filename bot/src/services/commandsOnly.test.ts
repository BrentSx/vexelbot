import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { Message } from "discord.js";

import { enforceCommandsOnly } from "./commandsOnly.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function fakeMessage(opts: { authorBot: boolean; channelId: string; deleted: boolean[] }): Message {
  return {
    guildId: "1",
    channelId: opts.channelId,
    id: "99",
    author: { bot: opts.authorBot },
    delete: async () => {
      opts.deleted.push(true);
    },
  } as unknown as Message;
}

test("enforceCommandsOnly ignores bot messages", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ guild_id: 1, module: "commandsonly", enabled: true, config: { channel_ids: [555] } }), {
      status: 200,
    })) as typeof fetch;

  const deleted: boolean[] = [];
  await enforceCommandsOnly(fakeMessage({ authorBot: true, channelId: "555", deleted }));
  assert.deepEqual(deleted, []);
});

test("enforceCommandsOnly does nothing when the module is disabled", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ guild_id: 1, module: "commandsonly", enabled: false, config: { channel_ids: [555] } }), {
      status: 200,
    })) as typeof fetch;

  const deleted: boolean[] = [];
  await enforceCommandsOnly(fakeMessage({ authorBot: false, channelId: "555", deleted }));
  assert.deepEqual(deleted, []);
});

test("enforceCommandsOnly leaves other channels alone", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ guild_id: 1, module: "commandsonly", enabled: true, config: { channel_ids: [555] } }), {
      status: 200,
    })) as typeof fetch;

  const deleted: boolean[] = [];
  await enforceCommandsOnly(fakeMessage({ authorBot: false, channelId: "999", deleted }));
  assert.deepEqual(deleted, []);
});

test("enforceCommandsOnly deletes a plain message in a configured channel", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ guild_id: 1, module: "commandsonly", enabled: true, config: { channel_ids: [555] } }), {
      status: 200,
    })) as typeof fetch;

  const deleted: boolean[] = [];
  await enforceCommandsOnly(fakeMessage({ authorBot: false, channelId: "555", deleted }));
  assert.deepEqual(deleted, [true]);
});
