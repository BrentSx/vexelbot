import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("case")
    .setDescription("Look up a single moderation case by number")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addIntegerOption((o) => o.setName("number").setDescription("Case number").setRequired(true).setMinValue(1)) as SlashCommandBuilder,
  permission: "moderator",

  async execute(interaction) {
    const number = interaction.options.getInteger("number", true);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const c = await api.getCase(interaction.guildId!, number);
      const lines = [
        `**Case #${c.case_number}** — ${c.action}${c.active ? "" : " (inactive)"}`,
        `User: <@${c.user_id}>`,
        `Moderator: <@${c.moderator_id}>`,
        `Reason: ${c.reason ?? "no reason given"}`,
        `When: <t:${Math.floor(new Date(c.created_at).getTime() / 1000)}:F>`,
      ];
      if (c.duration_seconds) lines.push(`Duration: ${Math.round(c.duration_seconds / 60)} minute(s)`);
      await interaction.editReply(lines.join("\n"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.editReply(`No case #${number} found in this server.`);
        return;
      }
      throw err;
    }
  },
};

export default command;
