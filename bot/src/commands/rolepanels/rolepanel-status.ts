import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-status")
    .setDescription("Enable or disable a published panel (disabling blocks new selections, keeps the message)")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID").setRequired(true))
    .addStringOption((o) =>
      o
        .setName("status")
        .setDescription("New status")
        .setRequired(true)
        .addChoices({ name: "Enabled", value: "published" }, { name: "Disabled", value: "disabled" })
    ) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    const status = interaction.options.getString("status", true) as "published" | "disabled";

    try {
      await api.updateRolePanel(panelId, { status });
      await interaction.reply({ content: `Panel \`${panelId}\` is now **${status}**.`, flags: MessageFlags.Ephemeral });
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
