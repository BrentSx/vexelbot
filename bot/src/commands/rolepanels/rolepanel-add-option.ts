import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { canAssignRole } from "../../middleware/permissions.js";
import { api, ApiError, type RoleButtonStyle } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-add-option")
    .setDescription("Add a role option to a selection group")
    .addIntegerOption((o) => o.setName("group_id").setDescription("Group ID from /rolepanel-add-group").setRequired(true))
    .addRoleOption((o) => o.setName("role").setDescription("Role members will get").setRequired(true))
    .addStringOption((o) => o.setName("label").setDescription("Button/dropdown label").setRequired(true))
    .addStringOption((o) => o.setName("description").setDescription("Dropdown description (ignored for buttons/reactions)"))
    .addStringOption((o) => o.setName("emoji").setDescription("Emoji — unicode, or a custom emoji from this server"))
    .addStringOption((o) =>
      o
        .setName("style")
        .setDescription("Button color (buttons only)")
        .addChoices(
          { name: "Primary (blurple)", value: "primary" },
          { name: "Secondary (grey)", value: "secondary" },
          { name: "Success (green)", value: "success" },
          { name: "Danger (red)", value: "danger" }
        )
    )
    .addRoleOption((o) => o.setName("requires_role").setDescription("Member must already have this role to pick this option"))
    .addRoleOption((o) => o.setName("conflicts_with").setDescription("Member can't already have this role to pick this option"))
    .addIntegerOption((o) =>
      o.setName("max_members").setDescription("Cap on how many members can hold this role via this panel").setMinValue(1)
    ) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const groupId = interaction.options.getInteger("group_id", true);
    const role = interaction.options.getRole("role", true);
    const label = interaction.options.getString("label", true);
    const description = interaction.options.getString("description");
    const emoji = interaction.options.getString("emoji");
    const style = interaction.options.getString("style") as RoleButtonStyle | null;
    const requiresRole = interaction.options.getRole("requires_role");
    const conflictsWith = interaction.options.getRole("conflicts_with");
    const maxMembers = interaction.options.getInteger("max_members");

    const botMember = interaction.guild!.members.me;
    const fullRole = await interaction.guild!.roles.fetch(role.id).catch(() => null);
    if (!botMember || !fullRole) {
      await interaction.reply({ content: "Couldn't verify that role — try again.", flags: MessageFlags.Ephemeral });
      return;
    }

    const check = canAssignRole(botMember, fullRole);
    if (!check.allowed) {
      await interaction.reply({ content: check.reason!, flags: MessageFlags.Ephemeral });
      return;
    }

    try {
      const option = await api.createRoleOption(groupId, {
        role_id: Number(role.id),
        label,
        description,
        emoji,
        style,
        requires_role_id: requiresRole ? Number(requiresRole.id) : null,
        conflicts_with_role_ids: conflictsWith ? [Number(conflictsWith.id)] : [],
        max_members: maxMembers,
      });
      await interaction.reply({
        content: `Added option **${option.label}** (ID \`${option.id}\`) → <@&${role.id}> to group \`${groupId}\`.`,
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
