import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { INVITE_TRACKING_UNAVAILABLE } from "../../services/inviteAvailability.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("inviter")
    .setDescription("Show who invited a member")
    .addUserOption((o) => o.setName("user").setDescription("Defaults to you")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    await interaction.reply({ content: INVITE_TRACKING_UNAVAILABLE, flags: MessageFlags.Ephemeral });
  },
};

export default command;
