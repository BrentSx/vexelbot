import { EmbedBuilder, SlashCommandBuilder } from "discord.js";

import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder().setName("ping").setDescription("Check the bot's latency") as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    await interaction.reply("Pinging…");
    const sent = await interaction.fetchReply();
    const roundTripMs = sent.createdTimestamp - interaction.createdTimestamp;
    const wsPingMs = interaction.client.ws.ping;

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("\u{1F3D3} Pong!")
      .addFields(
        { name: "Round trip", value: `${roundTripMs}ms`, inline: true },
        { name: "Gateway", value: wsPingMs >= 0 ? `${Math.round(wsPingMs)}ms` : "n/a", inline: true }
      );

    await interaction.editReply({ content: null, embeds: [embed] });
  },
};

export default command;
