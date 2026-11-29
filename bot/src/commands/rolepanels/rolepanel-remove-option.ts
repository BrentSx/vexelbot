import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-remove-option")
    .setDescription("Remove a role option from a group (see IDs with /rolepanel-info)")
    .addIntegerOption((o) => o.setName("option_id").setDescription("Option ID").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const optionId = interaction.options.getInteger("option_id", true);
    await api.deleteRoleOption(optionId);
    await interaction.reply({
      content: `Removed option \`${optionId}\`. Run \`/rolepanel-publish\` again to refresh the live message.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
