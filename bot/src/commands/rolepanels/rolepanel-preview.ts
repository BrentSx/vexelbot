import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import { buildPanelComponents, buildPanelEmbed } from "../../services/rolePanels.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-preview")
    .setDescription("Preview a panel exactly as it will be posted (only visible to you)")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    try {
      const panel = await api.getRolePanel(panelId);
      const embed = buildPanelEmbed(panel);
      const rows = buildPanelComponents(panel);
      if (rows.length > 5) {
        await interaction.reply({
          content: `This panel needs ${rows.length} component rows, but Discord allows at most 5 per message — split it into a second panel.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.reply({ embeds: [embed], components: rows, flags: MessageFlags.Ephemeral });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.reply({ content: `No panel with ID \`${panelId}\`.`, flags: MessageFlags.Ephemeral });
        return;
      }
      throw err;
    }
  },
};

export default command;
