import assert from "node:assert/strict";
import { test } from "node:test";

import { PermissionsBitField } from "discord.js";

import { botCanActOn, canActOn, memberHasTier } from "./permissions.js";

// Minimal fakes standing in for discord.js GuildMember, since constructing a
// real one requires a live client/guild. These mock only what the pure
// functions under test actually read.
function fakeMember(opts: { id: string; rolePosition: number; permissions?: bigint[]; roleIds?: string[]; ownerId?: string }) {
  return {
    id: opts.id,
    guild: { ownerId: opts.ownerId ?? "owner-id" },
    permissions: new PermissionsBitField(opts.permissions ?? []),
    roles: {
      highest: { position: opts.rolePosition },
      cache: {
        some: (fn: (r: { id: string }) => boolean) => (opts.roleIds ?? []).some((id) => fn({ id })),
      },
    },
  } as never;
}

test("memberHasTier: 'any' always passes", () => {
  const member = fakeMember({ id: "1", rolePosition: 0 });
  assert.equal(memberHasTier(member, { admin: [], moderator: [] }, "any"), true);
});

test("memberHasTier: admin tier requires Administrator permission or admin staff role", () => {
  const noRoles = fakeMember({ id: "1", rolePosition: 5 });
  assert.equal(memberHasTier(noRoles, { admin: [], moderator: [] }, "admin"), false);

  const withAdminPerm = fakeMember({ id: "1", rolePosition: 5, permissions: [PermissionsBitField.Flags.Administrator] });
  assert.equal(memberHasTier(withAdminPerm, { admin: [], moderator: [] }, "admin"), true);

  const withAdminRole = fakeMember({ id: "1", rolePosition: 5, roleIds: ["admin-role"] });
  assert.equal(memberHasTier(withAdminRole, { admin: ["admin-role"], moderator: [] }, "admin"), true);
});

test("memberHasTier: moderator tier accepts admins and configured moderator roles", () => {
  const modRole = fakeMember({ id: "1", rolePosition: 3, roleIds: ["mod-role"] });
  assert.equal(memberHasTier(modRole, { admin: [], moderator: ["mod-role"] }, "moderator"), true);

  const admin = fakeMember({ id: "1", rolePosition: 3, permissions: [PermissionsBitField.Flags.Administrator] });
  assert.equal(memberHasTier(admin, { admin: [], moderator: [] }, "moderator"), true);

  const neither = fakeMember({ id: "1", rolePosition: 3 });
  assert.equal(memberHasTier(neither, { admin: [], moderator: ["mod-role"] }, "moderator"), false);
});

test("canActOn: can't target yourself", () => {
  const a = fakeMember({ id: "1", rolePosition: 5 });
  assert.equal(canActOn(a, a).allowed, false);
});

test("canActOn: can't target the server owner", () => {
  const owner = fakeMember({ id: "owner-id", rolePosition: 1, ownerId: "owner-id" });
  const actor = fakeMember({ id: "mod", rolePosition: 10, ownerId: "owner-id" });
  assert.equal(canActOn(actor, owner).allowed, false);
});

test("canActOn: actor needs a strictly higher role than target, unless actor is the owner", () => {
  const higher = fakeMember({ id: "mod", rolePosition: 10 });
  const lower = fakeMember({ id: "target", rolePosition: 5 });
  assert.equal(canActOn(higher, lower).allowed, true);

  const equal = fakeMember({ id: "mod", rolePosition: 5 });
  assert.equal(canActOn(equal, lower).allowed, false);

  const ownerActor = fakeMember({ id: "owner-id", rolePosition: 0, ownerId: "owner-id" });
  const higherTarget = fakeMember({ id: "target", rolePosition: 50, ownerId: "owner-id" });
  assert.equal(canActOn(ownerActor, higherTarget).allowed, true);
});

test("botCanActOn: bot needs a strictly higher role than the target", () => {
  const bot = fakeMember({ id: "bot", rolePosition: 10 });
  const target = fakeMember({ id: "target", rolePosition: 5 });
  assert.equal(botCanActOn(bot, target).allowed, true);

  const equalTarget = fakeMember({ id: "target2", rolePosition: 10 });
  assert.equal(botCanActOn(bot, equalTarget).allowed, false);
});
