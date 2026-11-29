import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-info")
    .setDescription("Show a panel's full structure — groups, options, and their IDs (needed to edit them)")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID from /rolepanel-list").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    try {
      const panel = await api.getRolePanel(panelId);
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`Panel #${panel.id} — ${panel.name}`)
        .setDescription(
          `Status: **${panel.status}** — <#${panel.channel_id}>${panel.message_id ? ` — message \`${panel.message_id}\`` : ""}`
        );

      if (panel.groups.length === 0) {
        embed.addFields({ name: "Groups", value: "_none yet — add one with /rolepanel-add-group_" });
      }

      for (const group of panel.groups) {
        const bounds = [
          group.min_selections != null ? `min ${group.min_selections}` : null,
          group.max_selections != null ? `max ${group.max_selections}` : null,
        ]
          .filter(Boolean)
          .join(", ");
        const value =
          group.options
            .map(
              (o) =>
                `\`${o.id}\` — <@&${o.role_id}> (**${o.label}**)${o.enabled ? "" : " — disabled"}${o.max_members != null ? ` — cap ${o.max_members}` : ""}`
            )
            .join("\n") || "_no options yet_";
        embed.addFields({
          name: `Group \`${group.id}\` — ${group.name} (${group.interaction_type}/${group.selection_mode}${bounds ? `, ${bounds}` : ""})`,
          value,
        });
      }

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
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
