import assert from "node:assert/strict";
import { test } from "node:test";

import { Collection } from "discord.js";

import type { NexusClient } from "../client.js";
import { commandDefinitions, loadCommands } from "./commands.js";

const EXPECTED_COMMANDS = [
  "ban",
  "case",
  "clearwarnings",
  "giveaway-cancel",
  "giveaway-end",
  "giveaway-leaderboard",
  "giveaway-start",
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
  "kick",
  "lock",
  "purge",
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
  }

  const defs = commandDefinitions(fakeClient);
  assert.equal(defs.length, EXPECTED_COMMANDS.length);
  for (const def of defs) {
    assert.ok(def.name && def.description);
  }
});
