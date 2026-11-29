import type { Message } from "discord.js";

import { enforceCommandsOnly } from "../services/commandsOnly.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "messageCreate",
  async execute(_client, message: Message) {
    try {
      await enforceCommandsOnly(message);
    } catch (err) {
      logger.error({ err, guildId: message.guildId, messageId: message.id }, "Failed to enforce commands-only channel");
    }
  },
};

export default event;
