import { SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invites")
    .setDescription("Show someone's invite stats")
    .addUserOption((o) => o.setName("user").setDescription("Defaults to you")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const target = interaction.options.getUser("user") ?? interaction.user;

    await interaction.deferReply();

    const stats = await api.getInviteStats(interaction.guildId!, target.id);

    const lines = [
      `**${target.tag}'s invites**`,
      `Total: **${stats.total}**`,
      `Regular: ${stats.regular} • Bonus: ${stats.bonus} • Left: ${stats.left} • Fake: ${stats.fake}`,
      `Currently active: ${stats.active}`,
    ];

    await interaction.editReply(lines.join("\n"));
  },
};

export default command;
