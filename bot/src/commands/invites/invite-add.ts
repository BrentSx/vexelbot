import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import { canManageInviteBonuses } from "../../middleware/permissions.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-add")
    .setDescription("Add bonus invites to a member")
    .addUserOption((o) => o.setName("user").setDescription("User to give bonus invites to").setRequired(true))
    .addIntegerOption((o) => o.setName("amount").setDescription("Number of bonus invites to add").setRequired(true).setMinValue(1))
    .addStringOption((o) => o.setName("reason").setDescription("Reason")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const permCheck = await canManageInviteBonuses(interaction);
    if (!permCheck.allowed) {
      await interaction.reply({ content: permCheck.reason!, flags: MessageFlags.Ephemeral });
      return;
    }

    const target = interaction.options.getUser("user", true);
    const amount = interaction.options.getInteger("amount", true);
    const reason = interaction.options.getString("reason") ?? undefined;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    await api.addInviteBonus(interaction.guildId!, target.id, amount, interaction.user.id, reason);
    const stats = await api.getInviteStats(interaction.guildId!, target.id);

    await interaction.editReply(`Added ${amount} bonus invite(s) to ${target.tag}. They now have ${stats.total} total.`);
  },
};

export default command;
