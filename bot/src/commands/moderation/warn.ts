import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { caseSummary, recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Log a warning against a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to warn").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Reason for the warning").setRequired(true)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const caseRecord = await recordCase({
      guildId: interaction.guildId!,
      userId: target.id,
      moderatorId: interaction.user.id,
      action: "warn",
      reason,
    });

    await interaction.editReply(caseSummary(caseRecord, "Warn", target.tag, reason));
  },
};

export default command;
