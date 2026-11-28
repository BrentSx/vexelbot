import assert from "node:assert/strict";
import { test } from "node:test";

import type { NexusClient } from "../client.js";
import { loadEvents } from "./events.js";

test("loadEvents binds all event files without throwing", async () => {
  const handlers: { once: Record<string, unknown>; on: Record<string, unknown> } = { once: {}, on: {} };
  const fakeClient = {
    once: (name: string, fn: unknown) => (handlers.once[name] = fn),
    on: (name: string, fn: unknown) => (handlers.on[name] = fn),
  } as unknown as NexusClient;

  await loadEvents(fakeClient);

  assert.ok(handlers.once.clientReady, "clientReady should be registered with once()");
  assert.ok(handlers.on.interactionCreate, "interactionCreate should be registered with on()");
  assert.ok(handlers.on.guildCreate, "guildCreate should be registered with on()");
  assert.ok(handlers.on.guildMemberAdd, "guildMemberAdd should be registered with on()");
  assert.ok(handlers.on.guildMemberRemove, "guildMemberRemove should be registered with on()");
  assert.ok(handlers.on.inviteCreate, "inviteCreate should be registered with on()");
  assert.ok(handlers.on.inviteDelete, "inviteDelete should be registered with on()");
});
