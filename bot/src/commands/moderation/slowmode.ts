import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("slowmode")
    .setDescription("Set this channel's slowmode delay")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption((o) =>
      o.setName("seconds").setDescription("Delay in seconds (0 to disable, max 21600)").setRequired(true).setMinValue(0).setMaxValue(21600)
    ) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const seconds = interaction.options.getInteger("seconds", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.channel;
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("This command only works in a text channel.");
      return;
    }

    await channel.setRateLimitPerUser(seconds);

    await recordCase({
      guildId: interaction.guildId!,
      userId: interaction.user.id,
      moderatorId: interaction.user.id,
      action: "slowmode",
      reason: `Set slowmode to ${seconds}s in #${channel.name}`,
    });

    await interaction.editReply(seconds === 0 ? "Slowmode disabled." : `Slowmode set to ${seconds}s.`);
  },
};

export default command;
