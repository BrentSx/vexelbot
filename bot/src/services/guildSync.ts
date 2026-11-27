import type { Guild } from "discord.js";

import { api } from "./apiClient.js";
import { logger } from "../utils/logger.js";

/**
 * Registers (or re-syncs the name of) one guild with the NEXUS API.
 * Used both for guilds the bot joins while already connected (guildCreate)
 * and for guilds the bot was already in before this process started: those
 * never fire "guildCreate" on login (discord.js only emits it for a genuinely
 * new join, not for hydrating the cache on startup), so without this every
 * pre-existing guild stays unknown to the API until it happens to leave and
 * rejoin.
 */
export async function syncGuild(guild: Guild): Promise<void> {
  try {
    await api.upsertGuild(guild.id, guild.name);
  } catch (err) {
    logger.error({ err, guildId: guild.id }, "Failed to sync guild with NEXUS API");
  }
}
