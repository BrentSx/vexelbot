import { ChannelType, SlashCommandBuilder } from "discord.js";

import { api } from "../../services/apiClient.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-config")
    .setDescription("Configure invite tracking for this server")
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Channel for join/leave notifications").addChannelTypes(ChannelType.GuildText)
    )
    .addBooleanOption((o) => o.setName("join_notifications").setDescription("Announce when someone joins"))
    .addBooleanOption((o) => o.setName("leave_notifications").setDescription("Announce when someone leaves"))
    .addIntegerOption((o) =>
      o.setName("fake_threshold_minutes").setDescription("Leaves within this many minutes of joining count as fake").setMinValue(1)
    )
    .addBooleanOption((o) => o.setName("leaderboard_enabled").setDescription("Enable /invite-leaderboard")) as SlashCommandBuilder,
  permission: "admin",

  async execute(interaction) {
    await interaction.deferReply();

    const channel = interaction.options.getChannel("channel");
    const joinNotifications = interaction.options.getBoolean("join_notifications");
    const leaveNotifications = interaction.options.getBoolean("leave_notifications");
    const fakeThresholdMinutes = interaction.options.getInteger("fake_threshold_minutes");
    const leaderboardEnabled = interaction.options.getBoolean("leaderboard_enabled");

    const config: Record<string, unknown> = {};
    if (channel) config.tracking_channel_id = channel.id;
    if (joinNotifications !== null) config.join_notifications = joinNotifications;
    if (leaveNotifications !== null) config.leave_notifications = leaveNotifications;
    if (fakeThresholdMinutes !== null) config.fake_invite_threshold_seconds = fakeThresholdMinutes * 60;
    if (leaderboardEnabled !== null) config.leaderboard_enabled = leaderboardEnabled;

    if (Object.keys(config).length === 0) {
      const current = await api.getModule(interaction.guildId!, "invites");
      await interaction.editReply(`Current invite config:\n\`\`\`json\n${JSON.stringify(current.config, null, 2)}\n\`\`\``);
      return;
    }

    const updated = await api.patchModule(interaction.guildId!, "invites", { enabled: true, config });
    await interaction.editReply(`Updated invite config:\n\`\`\`json\n${JSON.stringify(updated.config, null, 2)}\n\`\`\``);
  },
};

export default command;
