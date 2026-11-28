import { SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const PAGE_SIZE = 10;

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-leaderboard")
    .setDescription("Show the top inviters in this server")
    .addIntegerOption((o) => o.setName("page").setDescription("Page number").setMinValue(1)) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const page = interaction.options.getInteger("page") ?? 1;

    await interaction.deferReply();

    const moduleConfig = await api.getModule(interaction.guildId!, "invites").catch(() => null);
    if (moduleConfig?.config.leaderboard_enabled === false) {
      await interaction.editReply("The invite leaderboard is disabled on this server.");
      return;
    }

    const entries = await api.getInviteLeaderboard(interaction.guildId!, {
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

    if (entries.length === 0) {
      await interaction.editReply(page === 1 ? "No invite activity yet." : "No more entries.");
      return;
    }

    const lines = entries.map((e, i) => {
      const rank = (page - 1) * PAGE_SIZE + i + 1;
      return `**#${rank}** <@${e.user_id}> — ${e.total} invite(s) (${e.bonus} bonus, ${e.active} active)`;
    });

    await interaction.editReply(`**Invite Leaderboard** (page ${page})\n${lines.join("\n")}`);
  },
};

export default command;
