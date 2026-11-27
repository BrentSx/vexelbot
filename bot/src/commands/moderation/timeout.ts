import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { assertHierarchy } from "../../services/moderationHelpers.js";
import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const MAX_TIMEOUT_SECONDS = 28 * 24 * 60 * 60; // Vexel/Discord cap: 28 days

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Time out a member (they can read but not talk)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to time out").setRequired(true))
    .addIntegerOption((o) =>
      o
        .setName("minutes")
        .setDescription("Duration in minutes (max 40320 = 28 days)")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(40320)
    )
    .addStringOption((o) => o.setName("reason").setDescription("Reason for the timeout")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);
    const minutes = interaction.options.getInteger("minutes", true);
    const reason = interaction.options.getString("reason");
    const durationSeconds = Math.min(minutes * 60, MAX_TIMEOUT_SECONDS);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const member = await interaction.guild!.members.fetch(target.id).catch(() => null);
    if (!member) {
      await interaction.editReply("That user isn't in this server.");
      return;
    }

    const hierarchy = await assertHierarchy(interaction, member);
    if (!hierarchy.ok) {
      await interaction.editReply(hierarchy.reason!);
      return;
    }

    await member.timeout(durationSeconds * 1000, reason ?? undefined);

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId: target.id,
      moderatorId: interaction.user.id,
      action: "timeout",
      reason,
      durationSeconds,
    });

    await interaction.editReply(caseSummary(caseRecord, `Timeout (${minutes}m)`, target.tag, reason));
  },
};

export default command;
