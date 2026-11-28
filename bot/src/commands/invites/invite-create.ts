import { ChannelType, type GuildMember, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { createOrGetPersonalInvite } from "../../services/inviteTracking.js";
import { assertBotChannelPermission } from "../../services/moderationHelpers.js";
import type { Command } from "../../types.js";

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("invite-create")
    .setDescription("Get your personal invite link (reused unless you regenerate it)")
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Channel the invite points to (defaults to this one)").addChannelTypes(ChannelType.GuildText)
    )
    .addBooleanOption((o) => o.setName("regenerate").setDescription("Replace your existing link with a brand new one")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const regenerate = interaction.options.getBoolean("regenerate") ?? false;
    const requestedChannelId = interaction.options.getChannel("channel")?.id;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // getChannel() can return a partial/unresolved shape, so re-fetch the
    // real channel object rather than trusting it directly.
    const channel = requestedChannelId
      ? await interaction.guild!.channels.fetch(requestedChannelId).catch(() => null)
      : interaction.channel;

    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("Pick a text channel — this one doesn't work.");
      return;
    }

    const permCheck = await assertBotChannelPermission(interaction, channel, PermissionFlagsBits.CreateInstantInvite, "Create Invite");
    if (!permCheck.ok) {
      await interaction.editReply(permCheck.reason!);
      return;
    }

    const member = interaction.member as GuildMember;

    try {
      const invite = await createOrGetPersonalInvite(member, channel, regenerate);
      const url = `https://vexel.pulsedmc.net/invite/${invite.code}`;
      await interaction.editReply(
        `${regenerate ? "Your new personal invite link" : "Your personal invite link"}: ${url}\n` +
          "Anyone who joins through this link counts toward your invite stats (\`/invites\`)."
      );
    } catch (err) {
      await interaction.editReply("Couldn't create an invite right now — try again in a bit.");
      throw err;
    }
  },
};

export default command;
