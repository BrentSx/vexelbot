import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { assertBotChannelPermission } from "../../services/moderationHelpers.js";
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

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.channel;
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("This command only works in a text channel.");
      return;
    }

    const permCheck = await assertBotChannelPermission(interaction, channel, PermissionFlagsBits.ManageRoles, "Manage Roles");
    if (!permCheck.ok) {
      await interaction.editReply(permCheck.reason!);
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
