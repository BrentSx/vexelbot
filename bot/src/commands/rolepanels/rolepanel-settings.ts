import { ChannelType, MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-settings")
    .setDescription("Configure the optional role-assignment log channel")
    .addChannelOption((o) =>
      o
        .setName("logging_channel")
        .setDescription("Where role add/remove events get logged (omit to turn logging off)")
        .addChannelTypes(ChannelType.GuildText)
    ) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const channel = interaction.options.getChannel("logging_channel");
    await api.upsertRolePanelSettings(interaction.guildId!, channel ? Number(channel.id) : null);
    await interaction.reply({
      content: channel ? `Role-assignment logging set to <#${channel.id}>.` : "Role-assignment logging turned off.",
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
