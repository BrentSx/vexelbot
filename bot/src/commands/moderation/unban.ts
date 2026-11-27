import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Remove a ban, by user ID")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) => o.setName("user_id").setDescription("User ID to unban").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason for the unban")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const userId = interaction.options.getString("user_id", true);
    const reason = interaction.options.getString("reason");

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!/^\d{15,25}$/.test(userId)) {
      await interaction.editReply("That doesn't look like a valid user ID.");
      return;
    }

    const ban = await interaction.guild!.bans.fetch(userId).catch(() => null);
    if (!ban) {
      await interaction.editReply("That user isn't banned.");
      return;
    }

    await interaction.guild!.members.unban(userId, reason ?? undefined);

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId,
      moderatorId: interaction.user.id,
      action: "unban",
      reason,
    });

    await interaction.editReply(caseSummary(caseRecord, "Unban", ban.user.tag, reason));
  },
};

export default command;
