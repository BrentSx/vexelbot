import type { ChatInputCommandInteraction, GuildMember, GuildTextBasedChannel, PermissionResolvable } from "discord.js";

import { botCanActOn, canActOn } from "../middleware/permissions.js";

export interface HierarchyCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Checks the bot actually holds a given permission in a specific channel
 * before attempting an action that needs it (e.g. editing permission
 * overwrites needs ManageRoles). Without this, a missing bot permission
 * surfaces as an unhandled DiscordAPIError 50013 instead of a clear reply.
 */
export async function assertBotChannelPermission(
  interaction: ChatInputCommandInteraction,
  channel: GuildTextBasedChannel,
  permission: PermissionResolvable,
  label: string
): Promise<HierarchyCheckResult> {
  const botMember = await interaction.guild!.members.fetchMe();
  const perms = channel.permissionsFor(botMember);
  if (!perms?.has(permission)) {
    return { ok: false, reason: `I need the "${label}" permission in this channel to do that.` };
  }
  return { ok: true };
}

/**
 * Runs both hierarchy checks (invoker vs target, bot vs target) for commands
 * that target a specific guild member. Returns ok:false with a user-facing
 * reason the caller should reply with instead of proceeding.
 */
export async function assertHierarchy(
  interaction: ChatInputCommandInteraction,
  target: GuildMember
): Promise<HierarchyCheckResult> {
  const actor = interaction.member as GuildMember;

  const actorCheck = canActOn(actor, target);
  if (!actorCheck.allowed) return { ok: false, reason: actorCheck.reason };

  const botMember = await interaction.guild!.members.fetchMe();
  const botCheck = botCanActOn(botMember, target);
  if (!botCheck.allowed) return { ok: false, reason: botCheck.reason };

  return { ok: true };
}
