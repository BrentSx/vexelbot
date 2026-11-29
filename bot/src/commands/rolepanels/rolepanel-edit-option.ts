import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError, type RoleButtonStyle } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-edit-option")
    .setDescription("Edit an existing role option (see IDs with /rolepanel-info)")
    .addIntegerOption((o) => o.setName("option_id").setDescription("Option ID").setRequired(true))
    .addStringOption((o) => o.setName("label").setDescription("New label"))
    .addStringOption((o) => o.setName("description").setDescription("New dropdown description"))
    .addStringOption((o) => o.setName("emoji").setDescription("New emoji"))
    .addStringOption((o) =>
      o
        .setName("style")
        .setDescription("New button color (buttons only)")
        .addChoices(
          { name: "Primary (blurple)", value: "primary" },
          { name: "Secondary (grey)", value: "secondary" },
          { name: "Success (green)", value: "success" },
          { name: "Danger (red)", value: "danger" }
        )
    )
    .addRoleOption((o) => o.setName("requires_role").setDescription("New prerequisite role (pick @everyone to clear it)"))
    .addRoleOption((o) => o.setName("conflicts_with").setDescription("New conflicting role (pick @everyone to clear it)"))
    .addIntegerOption((o) => o.setName("max_members").setDescription("New cap (0 to remove it)").setMinValue(0))
    .addBooleanOption((o) => o.setName("enabled").setDescription("Enable or disable this option")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const optionId = interaction.options.getInteger("option_id", true);
    const label = interaction.options.getString("label");
    const description = interaction.options.getString("description");
    const emoji = interaction.options.getString("emoji");
    const style = interaction.options.getString("style") as RoleButtonStyle | null;
    const requiresRole = interaction.options.getRole("requires_role");
    const conflictsWith = interaction.options.getRole("conflicts_with");
    const maxMembers = interaction.options.getInteger("max_members");
    const enabled = interaction.options.getBoolean("enabled");

    const patch: Parameters<typeof api.updateRoleOption>[1] = {};
    if (label !== null) patch.label = label;
    if (description !== null) patch.description = description;
    if (emoji !== null) patch.emoji = emoji;
    if (style !== null) patch.style = style;
    if (requiresRole) patch.requires_role_id = requiresRole.id === interaction.guildId ? null : Number(requiresRole.id);
    if (conflictsWith) patch.conflicts_with_role_ids = conflictsWith.id === interaction.guildId ? [] : [Number(conflictsWith.id)];
    if (maxMembers !== null) patch.max_members = maxMembers === 0 ? null : maxMembers;
    if (enabled !== null) patch.enabled = enabled;

    if (Object.keys(patch).length === 0) {
      await interaction.reply({ content: "Pass at least one field to change.", flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      const option = await api.updateRoleOption(optionId, patch);
      await interaction.reply({
        content: `Updated option \`${option.id}\` (**${option.label}**). Run \`/rolepanel-publish\` again to refresh the live message.`,
        flags: MessageFlags.Ephemeral,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.reply({ content: `No option with ID \`${optionId}\`.`, flags: MessageFlags.Ephemeral });
        return;
      }
      throw err;
    }
  },
};

export default command;
