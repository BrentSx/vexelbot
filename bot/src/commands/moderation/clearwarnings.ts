import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("clearwarnings")
    .setDescription("Clear all active warnings for a member (kept in history, marked inactive)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to clear warnings for").setRequired(true)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const result = await api.clearWarnings(interaction.guildId!, target.id);

    await interaction.editReply(
      result.cleared === 0 ? `${target.tag} had no active warnings.` : `Cleared ${result.cleared} warning(s) for ${target.tag}.`
    );
  },
};

export default command;
