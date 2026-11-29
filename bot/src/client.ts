import { Client, Collection, GatewayIntentBits, Partials, RESTEvents } from "discord.js";

import { vexel } from "./config.js";
import type { Command } from "./types.js";
import { logger } from "./utils/logger.js";

export interface NexusClient extends Client {
  commands: Collection<string, Command>;
}

/**
 * Vexel is Discord-API-compatible: discord.js works unmodified once rest.api
 * and rest.cdn point at Vexel instead of Discord. discord.js then discovers
 * the gateway address itself via GET /gateway/bot against that same base, so
 * no separate gateway override is needed or supported here.
 */
export function createClient(): NexusClient {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildInvites,
      GatewayIntentBits.MessageContent,
      // Needed for reaction-role emoji add/remove (messageReactionAdd/Remove).
      GatewayIntentBits.GuildMessageReactions,
      // Deliberately NOT requesting GuildModeration: we don't listen for
      // guildBanAdd/guildBanRemove, and that intent is also what makes Vexel
      // dispatch GUILD_AUDIT_LOG_ENTRY_CREATE — which crashed discord.js's
      // own audit-log-entry parser (a payload-shape mismatch) with a
      // repeating unhandled rejection the moment any audit-logged action
      // happened. All our moderation actions go through REST directly and
      // never needed this intent.
    ],
    // Reaction events on a message NEXUS hasn't seen since startup (the
    // common case for older role panels) arrive with partial data unless
    // these are opted into — otherwise discord.js silently drops them.
    partials: [Partials.Message, Partials.Reaction, Partials.User],
    rest: { api: vexel.apiBase, cdn: vexel.cdnBase },
  }) as NexusClient;

  client.commands = new Collection();

  // discord.js's REST manager retries 429s with the server-provided
  // retry_after automatically; this just makes it visible in logs instead of
  // failing silently under load.
  client.rest.on(RESTEvents.RateLimited, (info) => {
    logger.warn({ info }, "Rate limited by Vexel REST API");
  });

  return client;
}
