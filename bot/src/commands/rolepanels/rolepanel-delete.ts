import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-delete")
    .setDescription("Delete a role panel and its groups/options")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const panel = await api.getRolePanel(panelId).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    });
    if (!panel) {
      await interaction.editReply(`No panel with ID \`${panelId}\`.`);
      return;
    }

    if (panel.message_id) {
      const channel = await interaction.guild!.channels.fetch(String(panel.channel_id)).catch(() => null);
      if (channel?.isTextBased()) {
        await channel.messages.delete(String(panel.message_id)).catch(() => {});
      }
    }

    await api.deleteRolePanel(panelId);
    await interaction.editReply(`Deleted panel **${panel.name}**.`);
  },
};

export default command;
