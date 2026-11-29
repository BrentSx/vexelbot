import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const EMBED_FIELDS = ["title", "description", "color", "footer", "thumbnail_url", "image_url"] as const;

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-set-embed")
    .setDescription("Customize a panel's embed appearance")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID").setRequired(true))
    .addStringOption((o) => o.setName("title").setDescription("Embed title"))
    .addStringOption((o) => o.setName("description").setDescription("Embed description"))
    .addStringOption((o) => o.setName("color").setDescription("Hex color, e.g. #5865F2"))
    .addStringOption((o) => o.setName("footer").setDescription("Footer text"))
    .addStringOption((o) => o.setName("thumbnail_url").setDescription("Small image URL (top right)"))
    .addStringOption((o) => o.setName("image_url").setDescription("Large image URL (bottom)")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    const embedPatch: Record<string, string> = {};
    for (const field of EMBED_FIELDS) {
      const value = interaction.options.getString(field);
      if (value !== null) embedPatch[field] = value;
    }

    if (Object.keys(embedPatch).length === 0) {
      await interaction.reply({ content: "Pass at least one field to change.", flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      await api.updateRolePanel(panelId, { embed_config: embedPatch });
      await interaction.reply({
        content: `Updated the embed for panel \`${panelId}\`. Run \`/rolepanel-preview panel_id:${panelId}\` to see it.`,
        flags: MessageFlags.Ephemeral,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.reply({ content: `No panel with ID \`${panelId}\`.`, flags: MessageFlags.Ephemeral });
        return;
      }
      throw err;
    }
  },
};

export default command;
