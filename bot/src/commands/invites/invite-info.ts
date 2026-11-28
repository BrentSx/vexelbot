import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { INVITE_TRACKING_UNAVAILABLE } from "../../services/inviteAvailability.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-info")
    .setDescription("Show information about a specific invite code")
    .addStringOption((o) => o.setName("code").setDescription("Invite code").setRequired(true)) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    await interaction.reply({ content: INVITE_TRACKING_UNAVAILABLE, flags: MessageFlags.Ephemeral });
  },
};

export default command;
