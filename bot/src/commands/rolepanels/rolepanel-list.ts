import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder().setName("rolepanel-list").setDescription("List this server's reaction-role panels") as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panels = await api.listRolePanels(interaction.guildId!);
    if (panels.length === 0) {
      await interaction.reply({ content: "No role panels yet — create one with `/rolepanel-create`.", flags: MessageFlags.Ephemeral });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("Role Panels")
      .setDescription(
        panels
          .map((p) => `**#${p.id} — ${p.name}** (${p.status}) — <#${p.channel_id}>${p.message_id ? ` — message \`${p.message_id}\`` : ""}`)
          .join("\n")
      );
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};

export default command;
