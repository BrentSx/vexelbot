import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { ChatInputCommandInteraction, GuildMember } from "discord.js";

import { canManageInviteBonuses } from "./permissions.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function fakeInteraction(opts: { roleIds?: string[]; isAdmin?: boolean }): ChatInputCommandInteraction {
  const member = {
    roles: { cache: { some: (fn: (r: { id: string }) => boolean) => (opts.roleIds ?? []).some((id) => fn({ id })) } },
    permissions: { has: () => opts.isAdmin ?? false },
  } as unknown as GuildMember;

  return {
    inGuild: () => true,
    member,
    guildId: "1",
  } as unknown as ChatInputCommandInteraction;
}

function mockFetch(bonusRoleIds: string[]) {
  global.fetch = (async (url: string) => {
    if (String(url).includes("/modules/invites")) {
      return new Response(
        JSON.stringify({ guild_id: 1, module: "invites", enabled: true, config: { bonus_permission_role_ids: bonusRoleIds } }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ id: 1, name: "g", settings: { staff_roles: { admin: [], moderator: [] } } }), {
      status: 200,
    });
  }) as typeof fetch;
}

test("canManageInviteBonuses: allows anyone when no bonus roles are configured", async () => {
  mockFetch([]);
  const result = await canManageInviteBonuses(fakeInteraction({}));
  assert.equal(result.allowed, true);
});

test("canManageInviteBonuses: denies a plain member when bonus roles are configured", async () => {
  mockFetch(["bonus-role"]);
  const result = await canManageInviteBonuses(fakeInteraction({}));
  assert.equal(result.allowed, false);
});

test("canManageInviteBonuses: allows a member with the configured bonus role", async () => {
  mockFetch(["bonus-role"]);
  const result = await canManageInviteBonuses(fakeInteraction({ roleIds: ["bonus-role"] }));
  assert.equal(result.allowed, true);
});

test("canManageInviteBonuses: allows an admin even without the specific bonus role", async () => {
  mockFetch(["bonus-role"]);
  const result = await canManageInviteBonuses(fakeInteraction({ isAdmin: true }));
  assert.equal(result.allowed, true);
});
