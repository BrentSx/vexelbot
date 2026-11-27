import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("warnings")
    .setDescription("List a member's active warnings")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to check").setRequired(true)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const cases = await api.listModerationCases(interaction.guildId!, { userId: target.id, action: "warn" });
    const active = cases.filter((c) => c.active);

    if (active.length === 0) {
      await interaction.editReply(`${target.tag} has no active warnings.`);
      return;
    }

    const lines = active.map((c) => `**#${c.case_number}** — ${c.reason ?? "no reason given"} (<t:${Math.floor(new Date(c.created_at).getTime() / 1000)}:R>)`);
    await interaction.editReply(`${target.tag} has ${active.length} active warning(s):\n${lines.join("\n")}`);
  },
};

export default command;
