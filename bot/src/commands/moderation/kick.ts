import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { assertHierarchy } from "../../services/moderationHelpers.js";
import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member from the server")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to kick").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason for the kick")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason");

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

    await member.kick(reason ?? undefined);

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId: target.id,
      moderatorId: interaction.user.id,
      action: "kick",
      reason,
    });

    await interaction.editReply(caseSummary(caseRecord, "Kick", target.tag, reason));
  },
};

export default command;
