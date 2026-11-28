import type { Guild } from "discord.js";

import { syncGuild } from "../services/guildSync.js";
import { hydrateGuildInvites } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "guildCreate",
  async execute(_client, guild: Guild) {
    await syncGuild(guild);
    await hydrateGuildInvites(guild);
    logger.info(`Registered newly-joined guild with NEXUS API: ${guild.name} (${guild.id})`);
  },
};

export default event;
