import type { MessageReaction, PartialMessageReaction, PartialUser, User } from "discord.js";

import { handleRoleReactionAdd } from "../services/rolePanels.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "messageReactionAdd",
  async execute(_client, reaction: MessageReaction | PartialMessageReaction, user: User | PartialUser) {
    try {
      await handleRoleReactionAdd(reaction, user);
    } catch (err) {
      logger.error({ err }, "Failed to process reaction-role add");
    }
  },
};

export default event;
