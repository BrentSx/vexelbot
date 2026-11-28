import { SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import { buildLeaderboardEmbed } from "../../services/giveaways.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("giveaway-leaderboard")
    .setDescription("Show the current giveaway's standings") as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    await interaction.deferReply();

    try {
      const giveaway = await api.getActiveGiveaway(interaction.guildId!);
      const leaderboard = await api.getGiveawayLeaderboard(giveaway.id, { limit: 10 });
      await interaction.editReply({ embeds: [buildLeaderboardEmbed(giveaway, leaderboard)] });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.editReply("There's no active giveaway right now.");
        return;
      }
      throw err;
    }
  },
};

export default command;
