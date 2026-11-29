import { ChannelType, MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-create")
    .setDescription("Create a new reaction-role panel (draft — not posted until you publish it)")
    .addStringOption((o) => o.setName("name").setDescription("Internal name for this panel").setRequired(true))
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Where this panel will be posted").addChannelTypes(ChannelType.GuildText).setRequired(true)
    )
    .addStringOption((o) => o.setName("description").setDescription("Shown in the panel's embed")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const name = interaction.options.getString("name", true);
    const channel = interaction.options.getChannel("channel", true);
    const description = interaction.options.getString("description");

    const panel = await api.createRolePanel({
      guild_id: Number(interaction.guildId),
      channel_id: Number(channel.id),
      name,
      description,
      created_by: Number(interaction.user.id),
    });

    await interaction.reply({
      content:
        `Created panel **${panel.name}** (ID \`${panel.id}\`) as a draft, targeting <#${channel.id}>.\n` +
        `Next: \`/rolepanel-add-group panel_id:${panel.id}\` to add a selection group, then \`/rolepanel-add-option\` for each role.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
