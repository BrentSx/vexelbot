import type { GuildMember, PartialGuildMember } from "discord.js";

import { handleMemberLeave } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "guildMemberRemove",
  async execute(_client, member: GuildMember | PartialGuildMember) {
    try {
      await handleMemberLeave(member);
    } catch (err) {
      logger.error({ err, guildId: member.guild.id, memberId: member.id }, "Failed to process member leave for invite tracking");
    }
  },
};

export default event;
