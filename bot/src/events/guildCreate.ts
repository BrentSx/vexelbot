import type { Guild } from "discord.js";

import { api } from "../services/apiClient.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "guildCreate",
  async execute(_client, guild: Guild) {
    try {
      await api.upsertGuild(guild.id, guild.name);
      logger.info(`Registered guild in NEXUS API: ${guild.name} (${guild.id})`);
    } catch (err) {
      logger.error({ err, guildId: guild.id }, "Failed to register guild with NEXUS API");
    }
  },
};

export default event;
