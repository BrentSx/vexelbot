import assert from "node:assert/strict";
import { test } from "node:test";

import { Collection } from "discord.js";

import type { NexusClient } from "../client.js";
import { commandDefinitions, loadCommands } from "./commands.js";

const EXPECTED_COMMANDS = [
  "ban",
  "case",
  "clearwarnings",
  "commandsonly",
  "giveaway-cancel",
  "giveaway-end",
  "giveaway-leaderboard",
  "giveaway-start",
  "help",
  "history",
  "invite-add",
  "invite-config",
  "invite-create",
  "invite-info",
  "invite-leaderboard",
  "invite-remove",
  "invite-reset",
  "inviter",
  "invites",
  "joinrole",
  "kick",
  "lock",
  "ping",
  "purge",
  "rolepanel-add-group",
  "rolepanel-add-option",
  "rolepanel-create",
  "rolepanel-delete",
  "rolepanel-edit-group",
  "rolepanel-edit-option",
  "rolepanel-info",
  "rolepanel-list",
  "rolepanel-preview",
  "rolepanel-publish",
  "rolepanel-remove-group",
  "rolepanel-remove-option",
  "rolepanel-set-embed",
  "rolepanel-settings",
  "rolepanel-status",
  "slowmode",
  "stock",
  "timeout",
  "unban",
  "unlock",
  "untimeout",
  "warn",
  "warnings",
];

test("loadCommands discovers every moderation command with a valid definition", async () => {
  const fakeClient = { commands: new Collection() } as NexusClient;
  await loadCommands(fakeClient);

  const names = [...fakeClient.commands.keys()].sort();
  assert.deepEqual(names, EXPECTED_COMMANDS);

  for (const command of fakeClient.commands.values()) {
    assert.equal(typeof command.execute, "function");
    assert.ok(["admin", "moderator", "any"].includes(command.permission));
    assert.ok(command.category, `${command.data.name} should have a category set by the loader`);
  }

  assert.equal(fakeClient.commands.get("ban")?.category, "Moderation");
  assert.equal(fakeClient.commands.get("invites")?.category, "Invites");
  assert.equal(fakeClient.commands.get("giveaway-start")?.category, "Giveaways");
  assert.equal(fakeClient.commands.get("ping")?.category, "Utility");
  assert.equal(fakeClient.commands.get("rolepanel-create")?.category, "Rolepanels");
  assert.equal(fakeClient.commands.get("joinrole")?.category, "Automation");
  assert.equal(fakeClient.commands.get("commandsonly")?.category, "Automation");

  const defs = commandDefinitions(fakeClient);
  assert.equal(defs.length, EXPECTED_COMMANDS.length);
  for (const def of defs) {
    assert.ok(def.name && def.description);
  }
});
