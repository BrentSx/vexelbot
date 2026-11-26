import { Routes } from "discord.js";

import type { NexusClient } from "../client.js";
import { commandDefinitions } from "../loaders/commands.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "ready",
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
  },
};

export default event;
