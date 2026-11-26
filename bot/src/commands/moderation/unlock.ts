import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Allow @everyone to send messages in this channel again")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption((o) => o.setName("reason").setDescription("Reason for unlocking")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const reason = interaction.options.getString("reason");

    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("This command only works in a text channel.");
      return;
    }

    await channel.permissionOverwrites.edit(interaction.guild!.roles.everyone, { SendMessages: null }, { reason: reason ?? undefined });

    await recordCase({
      guildId: interaction.guildId!,
      userId: interaction.user.id,
      moderatorId: interaction.user.id,
      action: "unlock",
      reason,
    });

    await interaction.editReply(`\u{1F513} Unlocked #${channel.name}.`);
  },
};

export default command;
