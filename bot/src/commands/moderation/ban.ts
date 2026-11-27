import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { assertHierarchy } from "../../services/moderationHelpers.js";
import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a member from the server")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to ban").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason for the ban"))
    .addIntegerOption((o) =>
      o.setName("delete_days").setDescription("Delete messages from the last N days (0-7)").setMinValue(0).setMaxValue(7)
    ) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason");
    const deleteDays = interaction.options.getInteger("delete_days") ?? 0;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetMember = await interaction.guild!.members.fetch(target.id).catch(() => null);
    if (targetMember) {
      const hierarchy = await assertHierarchy(interaction, targetMember);
      if (!hierarchy.ok) {
        await interaction.editReply(hierarchy.reason!);
        return;
      }
    }

    await interaction.guild!.members.ban(target.id, {
      reason: reason ?? undefined,
      deleteMessageSeconds: deleteDays * 86400,
    });

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId: target.id,
      moderatorId: interaction.user.id,
      action: "ban",
      reason,
    });

    await interaction.editReply(caseSummary(caseRecord, "Ban", target.tag, reason));
  },
};

export default command;
