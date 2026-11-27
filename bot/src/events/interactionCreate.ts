import { type ChatInputCommandInteraction, MessageFlags } from "discord.js";

import type { NexusClient } from "../client.js";
import { checkPermission } from "../middleware/permissions.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "interactionCreate",
  async execute(client: NexusClient, interaction: unknown) {
    if (!isChatInputCommand(interaction)) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) {
      logger.warn(`No handler for command: ${interaction.commandName}`);
      return;
    }

    const permissionCheck = await checkPermission(interaction, command.permission);
    if (!permissionCheck.allowed) {
      await interaction.reply({ content: permissionCheck.reason ?? "You can't use this command.", flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      await command.execute(interaction);
    } catch (err) {
      logger.error({ err, command: interaction.commandName }, "Command execution failed");
      const content = "Something went wrong running that command.";
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
      } else {
        await interaction.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    }
  },
};

function isChatInputCommand(interaction: unknown): interaction is ChatInputCommandInteraction {
  return (interaction as ChatInputCommandInteraction)?.isChatInputCommand?.() ?? false;
}

export default event;
