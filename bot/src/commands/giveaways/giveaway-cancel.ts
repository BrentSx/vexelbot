import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("giveaway-cancel")
    .setDescription("Cancel the active giveaway with no winner") as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const giveaway = await api.getActiveGiveaway(interaction.guildId!);
      await api.cancelGiveaway(giveaway.id);
      await interaction.editReply(`Cancelled the giveaway for **${giveaway.prize}**. No winner was picked.`);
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
