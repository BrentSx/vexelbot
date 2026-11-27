import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { recordCase } from "../../services/moderation.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Bulk delete recent messages in this channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) =>
      o.setName("count").setDescription("Number of messages to delete (1-100)").setRequired(true).setMinValue(1).setMaxValue(100)
    )
    .addUserOption((o) => o.setName("user").setDescription("Only delete messages from this user")) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const count = interaction.options.getInteger("count", true);
    const user = interaction.options.getUser("user");

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.channel;
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("This command only works in a text channel.");
      return;
    }

    const messages = await channel.messages.fetch({ limit: 100 });
    const targeted = user ? messages.filter((m) => m.author.id === user.id) : messages;
    const toDelete = [...targeted.values()].slice(0, count);

    const deleted = await channel.bulkDelete(toDelete, true);

    await recordCase({
      guildId: interaction.guildId!,
      userId: user?.id ?? interaction.user.id,
      moderatorId: interaction.user.id,
      action: "purge",
      reason: `Purged ${deleted.size} message(s)${user ? ` from ${user.tag}` : ""}`,
    });

    await interaction.editReply(`Deleted ${deleted.size} message(s).`);
  },
};

export default command;
