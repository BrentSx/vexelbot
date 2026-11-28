import { Client, Collection, GatewayIntentBits, RESTEvents } from "discord.js";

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
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildInvites,
      GatewayIntentBits.MessageContent,
    ],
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
