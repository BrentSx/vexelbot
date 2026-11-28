import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const INVITED_PREVIEW_LIMIT = 5;

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invites")
    .setDescription("Show someone's invite stats (private — only you see the reply)")
    .addUserOption((o) => o.setName("user").setDescription("Defaults to you")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const target = interaction.options.getUser("user") ?? interaction.user;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const stats = await api.getInviteStats(interaction.guildId!, target.id);

    const lines = [
      `**${target.tag}'s invites**`,
      `Total: **${stats.total}**`,
      `Regular: ${stats.regular} • Bonus: ${stats.bonus} • Left: ${stats.left} • Fake: ${stats.fake}`,
      `Currently active: ${stats.active}`,
    ];

    try {
      const personal = await api.getPersonalInvite(interaction.guildId!, target.id);
      lines.push(`Personal link: https://vexel.pulsedmc.net/invite/${personal.code}`);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) throw err;
      if (target.id === interaction.user.id) lines.push("No personal link yet — run `/invite-create` to get one.");
    }

    const invited = await api.listInvitedBy(interaction.guildId!, target.id, { limit: INVITED_PREVIEW_LIMIT });
    if (invited.length > 0) {
      const names = invited.map((j) => `<@${j.member_id}>${j.left_at ? " (left)" : ""}`);
      lines.push(
        `Invited: ${names.join(", ")}${stats.regular > INVITED_PREVIEW_LIMIT ? ` and ${stats.regular - INVITED_PREVIEW_LIMIT} more` : ""}`
      );
    }

    await interaction.editReply(lines.join("\n"));
  },
};

export default command;
