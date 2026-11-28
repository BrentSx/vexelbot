import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import type { Guild } from "discord.js";

import type { Giveaway, GiveawayLeaderboardEntry } from "./apiClient.js";
import { buildLeaderboardEmbed, buildStartEmbed, buildWinnerEmbed, checkAndFinalizeExpiredGiveaway } from "./giveaways.js";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

function fakeGiveaway(overrides: Partial<Giveaway> = {}): Giveaway {
  return {
    id: 1,
    guild_id: 1,
    status: "active",
    prize: "Nitro",
    channel_id: 100,
    created_by: 1,
    started_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 60_000).toISOString(),
    ended_at: null,
    winner_id: null,
    winner_invite_count: null,
    ...overrides,
  };
}

test("buildStartEmbed includes the prize and an end timestamp", () => {
  const embed = buildStartEmbed(fakeGiveaway({ prize: "Steam gift card" }));
  const json = embed.toJSON();
  assert.match(json.description ?? "", /Steam gift card/);
  assert.match(json.description ?? "", /<t:\d+:F>/);
});

test("buildLeaderboardEmbed shows medals for the top 3 and plain ranks after", () => {
  const entries: GiveawayLeaderboardEntry[] = [
    { user_id: 1, invite_count: 5 },
    { user_id: 2, invite_count: 3 },
    { user_id: 3, invite_count: 2 },
    { user_id: 4, invite_count: 1 },
  ];
  const embed = buildLeaderboardEmbed(fakeGiveaway(), entries);
  const standings = embed.toJSON().fields?.find((f) => f.name === "Standings")?.value ?? "";
  assert.match(standings, /\u{1F947}.*<@1>/u);
  assert.match(standings, /\u{1F948}.*<@2>/u);
  assert.match(standings, /\u{1F949}.*<@3>/u);
  assert.match(standings, /\*\*#4\*\*.*<@4>/);
});

test("buildLeaderboardEmbed handles no entries gracefully", () => {
  const embed = buildLeaderboardEmbed(fakeGiveaway(), []);
  const standings = embed.toJSON().fields?.find((f) => f.name === "Standings")?.value ?? "";
  assert.match(standings, /No invites tracked yet/);
});

test("buildWinnerEmbed announces the winner with their count", () => {
  const giveaway = fakeGiveaway({ status: "ended", winner_id: 42, winner_invite_count: 7 });
  const embed = buildWinnerEmbed(giveaway, [{ user_id: 42, invite_count: 7 }]);
  const winnerField = embed.toJSON().fields?.find((f) => f.name === "Winner")?.value ?? "";
  assert.match(winnerField, /<@42>/);
  assert.match(winnerField, /\*\*7\*\*/);
});

test("buildWinnerEmbed handles no winner gracefully", () => {
  const giveaway = fakeGiveaway({ status: "ended", winner_id: null, winner_invite_count: null });
  const embed = buildWinnerEmbed(giveaway, []);
  const winnerField = embed.toJSON().fields?.find((f) => f.name === "Winner")?.value ?? "";
  assert.match(winnerField, /No valid entries/);
});

test("checkAndFinalizeExpiredGiveaway does nothing when nothing is expiring", async () => {
  let endCalled = false;
  global.fetch = (async (url: string) => {
    if (String(url).includes("/giveaways/expiring/")) return new Response(JSON.stringify(null), { status: 200 });
    endCalled = true;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  const guild = { id: "1", channels: { fetch: async () => null } } as unknown as Guild;
  await checkAndFinalizeExpiredGiveaway(guild);
  assert.equal(endCalled, false);
});

test("checkAndFinalizeExpiredGiveaway ends an expiring giveaway and posts the result", async () => {
  const giveaway = fakeGiveaway({ status: "ended", winner_id: 9, winner_invite_count: 3 });
  let sentEmbed = false;

  global.fetch = (async (url: string, init?: RequestInit) => {
    const urlStr = String(url);
    if (urlStr.includes("/giveaways/expiring/")) return new Response(JSON.stringify(giveaway), { status: 200 });
    if (urlStr.endsWith("/end") && init?.method === "POST") {
      return new Response(JSON.stringify({ giveaway, leaderboard: [{ user_id: 9, invite_count: 3 }] }), { status: 200 });
    }
    throw new Error(`unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  const fakeChannel = {
    type: 0, // ChannelType.GuildText
    send: async () => {
      sentEmbed = true;
    },
  };
  const guild = { id: "1", channels: { fetch: async () => fakeChannel } } as unknown as Guild;

  await checkAndFinalizeExpiredGiveaway(guild);
  assert.equal(sentEmbed, true);
});
