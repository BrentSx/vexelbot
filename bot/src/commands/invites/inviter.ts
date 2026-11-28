import { SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("inviter")
    .setDescription("Show who invited a member")
    .addUserOption((o) => o.setName("user").setDescription("Defaults to you")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const target = interaction.options.getUser("user") ?? interaction.user;

    await interaction.deferReply();

    try {
      const join = await api.getInviter(interaction.guildId!, target.id);
      const joinedAt = `<t:${Math.floor(new Date(join.joined_at).getTime() / 1000)}:F>`;
      const lines = [`**${target.tag}** joined ${joinedAt}`];
      if (join.inviter_id) {
        lines.push(`Invited by: <@${join.inviter_id}>`);
      } else if (join.join_type === "vanity") {
        lines.push("Joined via the server's vanity URL.");
      } else {
        lines.push("Inviter unknown (no trackable invite was used).");
      }
      if (join.invite_code) lines.push(`Invite code: \`${join.invite_code}\``);
      await interaction.editReply(lines.join("\n"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.editReply(
          `No join record found for ${target.tag} — they likely joined before invite tracking started.`
        );
        return;
      }
      throw err;
    }
  },
};

export default command;
