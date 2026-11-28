import { ChannelType, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import { buildStartEmbed } from "../../services/giveaways.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("giveaway-start")
    .setDescription("Start an invite giveaway — whoever invites the most people wins")
    .addStringOption((o) => o.setName("prize").setDescription("What the winner gets").setRequired(true))
    .addIntegerOption((o) =>
      o.setName("duration_hours").setDescription("How long it runs, in hours (168 = 1 week)").setRequired(true).setMinValue(1)
    )
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Where to announce it (defaults to this channel)").addChannelTypes(ChannelType.GuildText)
    ) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const prize = interaction.options.getString("prize", true);
    const durationHours = interaction.options.getInteger("duration_hours", true);
    const requestedChannelId = interaction.options.getChannel("channel")?.id;

    await interaction.deferReply();

    const channel = requestedChannelId
      ? await interaction.guild!.channels.fetch(requestedChannelId).catch(() => null)
      : interaction.channel;

    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("Pick a text channel — this one doesn't work.");
      return;
    }

    const endsAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

    try {
      const giveaway = await api.createGiveaway({
        guild_id: Number(interaction.guildId),
        prize,
        ends_at: endsAt.toISOString(),
        channel_id: Number(channel.id),
        created_by: Number(interaction.user.id),
      });

      await channel.send({ embeds: [buildStartEmbed(giveaway)] });
      await interaction.editReply(
        channel.id === interaction.channelId
          ? "Giveaway started! \u{1F389}"
          : `Giveaway started in <#${channel.id}>! \u{1F389}`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await interaction.editReply("There's already an active giveaway in this server — end or cancel it first.");
        return;
      }
      throw err;
    }
  },
};

export default command;
