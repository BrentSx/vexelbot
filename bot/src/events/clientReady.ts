import { Routes } from "discord.js";

import type { NexusClient } from "../client.js";
import { commandDefinitions } from "../loaders/commands.js";
import { startGiveawayScheduler } from "../services/giveawayScheduler.js";
import { syncGuild } from "../services/guildSync.js";
import { hydrateGuildInvites } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  // discord.js renamed this from "ready" to "clientReady" to disambiguate it
  // from the gateway READY event; "ready" still works but logs a deprecation
  // warning on every startup and will stop emitting in v15.
  name: "clientReady",
  once: true,
  async execute(client: NexusClient) {
    logger.info(`Logged in as ${client.user?.tag}`);

    try {
      // client.rest is already pointed at Vexel via the Client constructor's rest.api option.
      await client.rest.put(Routes.applicationCommands(client.user!.id), { body: commandDefinitions(client) });
      logger.info(`Registered ${client.commands.size} slash command(s) globally`);
    } catch (err) {
      logger.error({ err }, "Failed to register slash commands");
    }

    // Guilds the bot was already in before this process started never fire
    // "guildCreate" (that's only for genuinely new joins), so sync them all
    // here instead of leaving them unknown to the API until they rejoin.
    const guilds = [...client.guilds.cache.values()];
    await Promise.all(guilds.map((guild) => syncGuild(guild)));
    logger.info(`Synced ${guilds.length} guild(s) with the NEXUS API`);

    // Seeds the invite-uses cache every startup; otherwise the first join
    // after a restart would have nothing to diff against.
    await Promise.all(guilds.map((guild) => hydrateGuildInvites(guild)));
    logger.info(`Hydrated invite cache for ${guilds.length} guild(s)`);

    startGiveawayScheduler(client);
  },
};

export default event;
