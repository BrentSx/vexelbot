import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { GuildMember, Invite, TextChannel } from "discord.js";

import { createOrGetPersonalInvite } from "./inviteTracking.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function fakeMember(opts: { guildId?: string; userId?: string } = {}): GuildMember {
  return {
    id: opts.userId ?? "42",
    user: { tag: "tester#0001" },
    guild: {
      id: opts.guildId ?? "1",
      invites: {
        fetch: async () => {
          throw new Error("fetch should be stubbed per-test");
        },
        delete: async () => undefined,
      },
    },
  } as unknown as GuildMember;
}

function fakeChannel(createdInvite: { code: string; uses?: number }): TextChannel {
  return {
    createInvite: async () => ({ code: createdInvite.code, uses: createdInvite.uses ?? 0, inviter: null }) as unknown as Invite,
  } as unknown as TextChannel;
}

test("createOrGetPersonalInvite returns the existing live invite without creating a new one", async () => {
  global.fetch = (async (url: string) => {
    if (String(url).includes("/invites/personal/")) return jsonResponse({ code: "existing" });
    throw new Error(`unexpected fetch: ${url}`);
  }) as typeof fetch;

  let createCalled = false;
  const member = fakeMember();
  (member.guild.invites as unknown as { fetch: unknown }).fetch = async () => ({ code: "existing", uses: 3 });
  const channel = {
    createInvite: async () => {
      createCalled = true;
      throw new Error("should not be called");
    },
  } as unknown as TextChannel;

  const result = await createOrGetPersonalInvite(member, channel, false);
  assert.equal(result.code, "existing");
  assert.equal(createCalled, false);
});

test("createOrGetPersonalInvite creates a new one when the DB record is stale (Vexel no longer has it)", async () => {
  global.fetch = (async (url: string) => {
    if (String(url).includes("/invites/personal/")) return jsonResponse({ code: "stale" });
    if (String(url).includes("/invites/") && String(url).includes("/stale")) return jsonResponse({ code: "stale" }); // PUT
    return jsonResponse({ code: "fresh" });
  }) as typeof fetch;

  const member = fakeMember();
  (member.guild.invites as unknown as { fetch: unknown }).fetch = async () => {
    throw new Error("not found on Vexel");
  };
  const channel = fakeChannel({ code: "fresh", uses: 0 });

  const result = await createOrGetPersonalInvite(member, channel, false);
  assert.equal(result.code, "fresh");
});

test("createOrGetPersonalInvite creates a new one when the member has no personal invite yet", async () => {
  global.fetch = (async (url: string) => {
    if (String(url).includes("/invites/personal/")) return new Response("", { status: 404 });
    return jsonResponse({ code: "brand-new" });
  }) as typeof fetch;

  const member = fakeMember();
  const channel = fakeChannel({ code: "brand-new" });

  const result = await createOrGetPersonalInvite(member, channel, false);
  assert.equal(result.code, "brand-new");
});

test("createOrGetPersonalInvite with regenerate:true deletes the old invite and creates a new one", async () => {
  let deleteCalledWithCode: string | undefined;
  global.fetch = (async (url: string, init?: RequestInit) => {
    const urlStr = String(url);
    if (urlStr.includes("/invites/personal/")) return jsonResponse({ code: "old-code" });
    if (init?.method === "DELETE") {
      deleteCalledWithCode = urlStr.split("/").pop();
      return new Response("", { status: 204 });
    }
    return jsonResponse({ code: "regenerated" });
  }) as typeof fetch;

  const member = fakeMember();
  let guildDeleteCalledWith: string | undefined;
  (member.guild.invites as unknown as { delete: unknown }).delete = async (code: string) => {
    guildDeleteCalledWith = code;
  };
  const channel = fakeChannel({ code: "regenerated" });

  const result = await createOrGetPersonalInvite(member, channel, true);
  assert.equal(result.code, "regenerated");
  assert.equal(guildDeleteCalledWith, "old-code");
  assert.equal(deleteCalledWithCode, "old-code");
});
