import { ChannelType, MessageFlags, SlashCommandBuilder } from "discord.js";

import { api, ApiError } from "../../services/apiClient.js";
import { applyMissingReactions, buildPanelComponents, buildPanelEmbed, reactionEmojisToApply } from "../../services/rolePanels.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("rolepanel-publish")
    .setDescription("Post a panel to its configured channel (or repost after edits)")
    .addIntegerOption((o) => o.setName("panel_id").setDescription("Panel ID").setRequired(true)) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const panelId = interaction.options.getInteger("panel_id", true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const panel = await api.getRolePanel(panelId).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    });
    if (!panel) {
      await interaction.editReply(`No panel with ID \`${panelId}\`.`);
      return;
    }

    if (panel.groups.length === 0 || panel.groups.every((g) => g.options.length === 0)) {
      await interaction.editReply("This panel has no groups/options yet — add at least one before publishing.");
      return;
    }

    const embed = buildPanelEmbed(panel);
    const rows = buildPanelComponents(panel);
    if (rows.length > 5) {
      await interaction.editReply(
        `This panel needs ${rows.length} component rows, but Discord allows at most 5 per message — split it into a second panel.`
      );
      return;
    }

    const channel = await interaction.guild!.channels.fetch(String(panel.channel_id)).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("The panel's configured channel no longer exists or isn't a text channel.");
      return;
    }

    const desiredEmojis = reactionEmojisToApply(panel);

    if (panel.message_id) {
      const existing = await channel.messages.fetch(String(panel.message_id)).catch(() => null);
      if (existing) {
        await existing.edit({ embeds: [embed], components: rows });
        await applyMissingReactions(existing, desiredEmojis);
        await api.publishRolePanel(panelId, existing.id);
        await interaction.editReply(`Refreshed the live panel in <#${channel.id}>.`);
        return;
      }
      // message_id was set but the message is gone (e.g. deleted) — post a new one below.
    }

    const message = await channel.send({ embeds: [embed], components: rows });
    for (const emoji of desiredEmojis) {
      await message.react(emoji).catch(() => {});
    }

    await api.publishRolePanel(panelId, message.id);
    await interaction.editReply(`Published to <#${channel.id}>.`);
  },
};

export default command;
