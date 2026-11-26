import type { ChatInputCommandInteraction, GuildMember } from "discord.js";

import { botCanActOn, canActOn } from "../middleware/permissions.js";

export interface HierarchyCheckResult {
  ok: boolean;
  reason?: string;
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
