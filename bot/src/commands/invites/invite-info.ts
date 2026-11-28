import { SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-info")
    .setDescription("Show information about a specific invite code")
    .addStringOption((o) => o.setName("code").setDescription("Invite code").setRequired(true)) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const code = interaction.options.getString("code", true);

    await interaction.deferReply();

    try {
      const invite = await api.getInviteInfo(interaction.guildId!, code);
      const lines = [`**Invite \`${invite.code}\`**`, `Uses: ${invite.uses}${invite.max_uses ? ` / ${invite.max_uses}` : ""}`];
      lines.push(invite.inviter_id ? `Created by: <@${invite.inviter_id}>` : "Created by: unknown");
      if (invite.created_at) lines.push(`Created: <t:${Math.floor(new Date(invite.created_at).getTime() / 1000)}:F>`);
      if (invite.expires_at) lines.push(`Expires: <t:${Math.floor(new Date(invite.expires_at).getTime() / 1000)}:F>`);
      await interaction.editReply(lines.join("\n"));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await interaction.editReply(`No invite with code \`${code}\` found (or it was deleted).`);
        return;
      }
      throw err;
    }
  },
};

export default command;
