import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { GuildMember } from "discord.js";

import { applyJoinRole } from "./joinRole.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function fakeMember(added: string[]): GuildMember {
  return {
    guild: { id: "1" },
    id: "42",
    roles: {
      add: async (id: string) => {
        added.push(id);
      },
    },
  } as unknown as GuildMember;
}

test("applyJoinRole does nothing when the module is disabled", async () => {
  global.fetch = (async () => new Response(JSON.stringify({ guild_id: 1, module: "joinrole", enabled: false, config: {} }), { status: 200 })) as typeof fetch;

  const added: string[] = [];
  await applyJoinRole(fakeMember(added));
  assert.deepEqual(added, []);
});

test("applyJoinRole does nothing when enabled but no role is configured", async () => {
  global.fetch = (async () => new Response(JSON.stringify({ guild_id: 1, module: "joinrole", enabled: true, config: {} }), { status: 200 })) as typeof fetch;

  const added: string[] = [];
  await applyJoinRole(fakeMember(added));
  assert.deepEqual(added, []);
});

test("applyJoinRole adds the configured role when enabled", async () => {
  global.fetch = (async () =>
    new Response(JSON.stringify({ guild_id: 1, module: "joinrole", enabled: true, config: { role_id: 777 } }), { status: 200 })) as typeof fetch;

  const added: string[] = [];
  await applyJoinRole(fakeMember(added));
  assert.deepEqual(added, ["777"]);
});
