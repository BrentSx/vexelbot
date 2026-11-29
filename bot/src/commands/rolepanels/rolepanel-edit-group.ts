import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError, type RoleSelectionMode } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-edit-group")
    .setDescription("Edit an existing selection group (see IDs with /rolepanel-info)")
    .addIntegerOption((o) => o.setName("group_id").setDescription("Group ID").setRequired(true))
    .addStringOption((o) => o.setName("name").setDescription("New name"))
    .addStringOption((o) =>
      o
        .setName("mode")
        .setDescription("New selection rule")
        .addChoices(
          { name: "Toggle (independent on/off)", value: "toggle" },
          { name: "Exclusive (only one at a time)", value: "exclusive" },
          { name: "Multiple (pick several)", value: "multi" }
        )
    )
    .addIntegerOption((o) => o.setName("min").setDescription("New minimum selections (0 to remove the floor)").setMinValue(0))
    .addIntegerOption((o) => o.setName("max").setDescription("New maximum selections (0 to remove the cap)").setMinValue(0)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const groupId = interaction.options.getInteger("group_id", true);
    const name = interaction.options.getString("name");
    const mode = interaction.options.getString("mode") as RoleSelectionMode | null;
    const min = interaction.options.getInteger("min");
    const max = interaction.options.getInteger("max");

    const patch: Parameters<typeof api.updateRoleGroup>[1] = {};
    if (name !== null) patch.name = name;
    if (mode !== null) patch.selection_mode = mode;
    if (min !== null) patch.min_selections = min === 0 ? null : min;
    if (max !== null) patch.max_selections = max === 0 ? null : max;

    if (Object.keys(patch).length === 0) {
      await interaction.reply({ content: "Pass at least one field to change.", flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      const group = await api.updateRoleGroup(groupId, patch);
      await interaction.reply({
        content: `Updated group \`${group.id}\` (**${group.name}**). Run \`/rolepanel-publish\` again to refresh the live message.`,
        flags: MessageFlags.Ephemeral,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.reply({ content: `No group with ID \`${groupId}\`.`, flags: MessageFlags.Ephemeral });
        return;
      }
      throw err;
    }
  },
};

export default command;
