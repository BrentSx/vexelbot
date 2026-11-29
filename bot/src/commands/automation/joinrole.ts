import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { canAssignRole } from "../../middleware/permissions.js";
import { api } from "../../services/apiClient.js";
import { JOIN_ROLE_MODULE } from "../../services/joinRole.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("joinrole")
    .setDescription("Automatically give new members a role when they join (no options: shows current setting)")
    .addRoleOption((o) => o.setName("role").setDescription("Role to give on join"))
    .addBooleanOption((o) => o.setName("enabled").setDescription("Turn join-role on or off")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const role = interaction.options.getRole("role");
    const enabledOption = interaction.options.getBoolean("enabled");

    if (role === null && enabledOption === null) {
      const current = await api.getModule(interaction.guildId!, JOIN_ROLE_MODULE);
      const roleId = current.config?.role_id as number | string | undefined;
      await interaction.reply({
        content: current.enabled && roleId ? `Join role is **on** — new members get <@&${roleId}>.` : "Join role is **off**.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (role) {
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
    }

    const current = await api.getModule(interaction.guildId!, JOIN_ROLE_MODULE);
    const config = role ? { ...current.config, role_id: Number(role.id) } : current.config;
    const enabled = enabledOption ?? (role ? true : current.enabled);

    await api.patchModule(interaction.guildId!, JOIN_ROLE_MODULE, { enabled, config });

    const roleId = config.role_id as number | undefined;
    await interaction.reply({
      content: enabled && roleId ? `Join role set — new members will get <@&${roleId}>.` : "Join role turned off.",
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
