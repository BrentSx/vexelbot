import { SlashCommandBuilder } from "discord.js";

import { getStock } from "../../services/altsClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("stock")
    .setDescription("Show current alt account stock levels (view only — no purchasing here)") as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    await interaction.deferReply();

    let levels: Record<string, number>;
    try {
      levels = await getStock();
    } catch {
      await interaction.editReply("Couldn't reach the stock API right now. Try again in a bit.");
      return;
    }

    const entries = Object.entries(levels);
    if (entries.length === 0) {
      await interaction.editReply("No stock data available right now.");
      return;
    }

    const lines = entries
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([type, count]) => `**${type}**: ${count > 0 ? count : "out of stock"}`);

    await interaction.editReply(`**Alt stock**\n${lines.join("\n")}`);
  },
};

export default command;
