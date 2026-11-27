import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("untimeout")
    .setDescription("Remove an active timeout from a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to remove timeout from").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason")) as SlashCommandBuilder,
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
    if (!member.communicationDisabledUntil) {
      await interaction.editReply("That user isn't timed out.");
      return;
    }

    await member.timeout(null, reason ?? undefined);

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId: target.id,
      moderatorId: interaction.user.id,
      action: "untimeout",
      reason,
    });

    await interaction.editReply(caseSummary(caseRecord, "Timeout removed", target.tag, reason));
  },
};

export default command;
