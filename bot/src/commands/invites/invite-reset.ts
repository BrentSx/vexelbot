import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import { canManageInviteBonuses } from "../../middleware/permissions.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-reset")
    .setDescription("Reset a member's invite statistics")
    .addUserOption((o) => o.setName("user").setDescription("User to reset").setRequired(true)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const permCheck = await canManageInviteBonuses(interaction);
    if (!permCheck.allowed) {
      await interaction.reply({ content: permCheck.reason!, flags: MessageFlags.Ephemeral });
      return;
    }

    const target = interaction.options.getUser("user", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    await api.resetInviteStats(interaction.guildId!, target.id, interaction.user.id);

    await interaction.editReply(`Reset invite statistics for ${target.tag}.`);
  },
};

export default command;
