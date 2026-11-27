import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("history")
    .setDescription("Show a member's full moderation history in this server")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName("user").setDescription("User to check").setRequired(true))
    .addIntegerOption((o) => o.setName("page").setDescription("Page number (10 per page)").setMinValue(1)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const target = interaction.options.getUser("user", true);
    const page = interaction.options.getInteger("page") ?? 1;
    const pageSize = 10;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const cases = await api.listModerationCases(interaction.guildId!, {
      userId: target.id,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    if (cases.length === 0) {
      await interaction.editReply(page === 1 ? `${target.tag} has no moderation history.` : `No more cases for ${target.tag}.`);
      return;
    }

    const lines = cases.map(
      (c) => `**#${c.case_number}** ${c.action}${c.active ? "" : " (inactive)"} — ${c.reason ?? "no reason given"}`
    );
    await interaction.editReply(`${target.tag}'s history (page ${page}):\n${lines.join("\n")}`);
  },
};

export default command;
