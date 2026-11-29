import type { MessageReaction, PartialMessageReaction, PartialUser, User } from "discord.js";

import { handleRoleReactionRemove } from "../services/rolePanels.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "messageReactionRemove",
  async execute(_client, reaction: MessageReaction | PartialMessageReaction, user: User | PartialUser) {
    try {
      await handleRoleReactionRemove(reaction, user);
    } catch (err) {
      logger.error({ err }, "Failed to process reaction-role remove");
    }
  },
};

export default event;
