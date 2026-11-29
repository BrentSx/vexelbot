import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError, type RoleInteractionType, type RoleSelectionMode } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-add-group")
    .setDescription("Add a selection group (buttons, dropdown, or emoji reactions) to a panel")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID from /rolepanel-list").setRequired(true))
    .addStringOption((o) => o.setName("name").setDescription("Group name, shown as a heading").setRequired(true))
    .addStringOption((o) =>
      o
        .setName("type")
        .setDescription("How members interact with this group")
        .setRequired(true)
        .addChoices(
          { name: "Buttons", value: "button" },
          { name: "Dropdown", value: "dropdown" },
          { name: "Emoji reactions", value: "reaction" }
        )
    )
    .addStringOption((o) =>
      o
        .setName("mode")
        .setDescription("Selection rule")
        .setRequired(true)
        .addChoices(
          { name: "Toggle (independent on/off)", value: "toggle" },
          { name: "Exclusive (only one at a time)", value: "exclusive" },
          { name: "Multiple (pick several)", value: "multi" }
        )
    )
    .addIntegerOption((o) => o.setName("min").setDescription("Minimum selections required").setMinValue(0))
    .addIntegerOption((o) => o.setName("max").setDescription("Maximum selections allowed").setMinValue(1)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    const name = interaction.options.getString("name", true);
    const interactionType = interaction.options.getString("type", true) as RoleInteractionType;
    const selectionMode = interaction.options.getString("mode", true) as RoleSelectionMode;
    const min = interaction.options.getInteger("min");
    const max = interaction.options.getInteger("max");

    try {
      const group = await api.createRoleGroup(panelId, {
        name,
        interaction_type: interactionType,
        selection_mode: selectionMode,
        min_selections: min,
        max_selections: max,
      });
      await interaction.reply({
        content: `Added group **${group.name}** (ID \`${group.id}\`) to panel \`${panelId}\`. Now add options with \`/rolepanel-add-option group_id:${group.id}\`.`,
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
