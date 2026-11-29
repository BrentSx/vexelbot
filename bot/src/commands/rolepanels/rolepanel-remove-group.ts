import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-remove-group")
    .setDescription("Remove a selection group and all its options (see IDs with /rolepanel-info)")
    .addIntegerOption((o) => o.setName("group_id").setDescription("Group ID").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const groupId = interaction.options.getInteger("group_id", true);
    await api.deleteRoleGroup(groupId);
    await interaction.reply({
      content: `Removed group \`${groupId}\`. Run \`/rolepanel-publish\` again to refresh the live message.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
