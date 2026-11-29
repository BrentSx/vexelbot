import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { assertBotChannelPermission } from "../../services/moderationHelpers.js";
import { api } from "../../services/apiClient.js";
import { COMMANDS_ONLY_MODULE, getChannelIds } from "../../services/commandsOnly.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("commandsonly")
    .setDescription("Make a channel commands-only: any regular message posted there gets deleted")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Channel to toggle (defaults to this channel)").addChannelTypes(ChannelType.GuildText)
    )
    .addBooleanOption((o) => o.setName("enabled").setDescription("Turn commands-only on or off for that channel")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    const channelOption = interaction.options.getChannel("channel");
    const enabledOption = interaction.options.getBoolean("enabled");
    const guildId = interaction.guildId!;

    if (channelOption === null && enabledOption === null) {
      const module = await api.getModule(guildId, COMMANDS_ONLY_MODULE);
      const ids = getChannelIds(module.config);
      await interaction.reply({
        content: ids.length ? `Commands-only is on in: ${ids.map((id) => `<#${id}>`).join(", ")}` : "Commands-only isn't set up in any channel.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const targetChannel = channelOption
      ? await interaction.guild!.channels.fetch(channelOption.id).catch(() => null)
      : interaction.channel;
    if (!targetChannel || targetChannel.type !== ChannelType.GuildText) {
      await interaction.reply({ content: "Pick a text channel for this.", flags: MessageFlags.Ephemeral });
      return;
    }

    const permCheck = await assertBotChannelPermission(interaction, targetChannel, PermissionFlagsBits.ManageMessages, "Manage Messages");
    if (!permCheck.ok) {
      await interaction.reply({ content: permCheck.reason!, flags: MessageFlags.Ephemeral });
      return;
    }

    const module = await api.getModule(guildId, COMMANDS_ONLY_MODULE);
    const ids = getChannelIds(module.config);
    const currentlyOn = ids.includes(targetChannel.id);
    const turnOn = enabledOption ?? !currentlyOn;

    const newIds = turnOn ? (currentlyOn ? ids : [...ids, targetChannel.id]) : ids.filter((id) => id !== targetChannel.id);

    await api.patchModule(guildId, COMMANDS_ONLY_MODULE, {
      enabled: newIds.length > 0,
      config: { ...module.config, channel_ids: newIds.map(Number) },
    });

    await interaction.reply({
      content: turnOn
        ? `<#${targetChannel.id}> is now commands-only — any regular message there will be deleted.`
        : `<#${targetChannel.id}> is no longer commands-only.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

export default command;
