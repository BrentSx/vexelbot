import type { GuildMember } from "discord.js";

import { handleMemberJoin } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "guildMemberAdd",
  async execute(_client, member: GuildMember) {
    try {
      await handleMemberJoin(member);
    } catch (err) {
      logger.error({ err, guildId: member.guild.id, memberId: member.id }, "Failed to process member join for invite tracking");
    }
  },
};

export default event;
