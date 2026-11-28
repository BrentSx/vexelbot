import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import { buildWinnerEmbed } from "../../services/giveaways.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("giveaway-end")
    .setDescription("End the active giveaway early and announce the winner now") as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let giveaway;
    try {
      giveaway = await api.getActiveGiveaway(interaction.guildId!);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.editReply("There's no active giveaway right now.");
        return;
      }
      throw err;
    }

    const result = await api.endGiveaway(giveaway.id);
    const embed = buildWinnerEmbed(result.giveaway, result.leaderboard);

    const announceChannel = giveaway.channel_id
      ? await interaction.guild!.channels.fetch(String(giveaway.channel_id)).catch(() => null)
      : null;

    if (announceChannel?.isTextBased()) {
      await announceChannel.send({ embeds: [embed] });
      await interaction.editReply(`Giveaway ended and announced in <#${announceChannel.id}>.`);
    } else {
      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export default command;
