import { type ChatInputCommandInteraction, type GuildMember, PermissionFlagsBits, type Role } from "discord.js";

import { api } from "../services/apiClient.js";
import type { CommandPermission } from "../types.js";
import { logger } from "../utils/logger.js";

export interface StaffRoles {
  admin: string[];
  moderator: string[];
}

const DEFAULT_STAFF_ROLES: StaffRoles = { admin: [], moderator: [] };

/** Reads per-guild custom staff roles from `guilds.settings.staff_roles`. Fails open to "no custom roles" on API error. */
export async function getStaffRoles(guildId: string): Promise<StaffRoles> {
  try {
    const guild = await api.getGuildConfig(guildId);
    const raw = guild.settings?.staff_roles as Partial<StaffRoles> | undefined;
    return {
      admin: raw?.admin ?? DEFAULT_STAFF_ROLES.admin,
      moderator: raw?.moderator ?? DEFAULT_STAFF_ROLES.moderator,
    };
  } catch (err) {
    logger.warn({ err, guildId }, "Failed to load staff roles, defaulting to none");
    return DEFAULT_STAFF_ROLES;
  }
}

/** Pure, testable: does this member satisfy the given permission tier? */
export function memberHasTier(member: GuildMember, staffRoles: StaffRoles, tier: CommandPermission): boolean {
  if (tier === "any") return true;

  const isAdmin = member.permissions.has(PermissionFlagsBits.Administrator) || member.roles.cache.some((r) => staffRoles.admin.includes(r.id));
  if (tier === "admin") return isAdmin;

  // "moderator" tier: admins count too, plus anyone with a configured moderator role.
  const isModerator = member.roles.cache.some((r) => staffRoles.moderator.includes(r.id));
  return isAdmin || isModerator;
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
}

export async function checkPermission(
  interaction: ChatInputCommandInteraction,
  required: CommandPermission
): Promise<PermissionCheckResult> {
  if (required === "any") return { allowed: true };
  if (!interaction.inGuild() || !interaction.member) {
    return { allowed: false, reason: "This command can only be used in a server." };
  }

  const member = interaction.member as GuildMember;
  const staffRoles = await getStaffRoles(interaction.guildId!);

  if (!memberHasTier(member, staffRoles, required)) {
    return {
      allowed: false,
      reason:
        required === "admin"
          ? "You need Administrator permission or an admin staff role to use this command."
          : "You need a moderator staff role (or Administrator) to use this command.",
    };
  }
  return { allowed: true };
}

/** Highest role position; @everyone (position 0) for members with no roles. */
function highestRolePosition(member: GuildMember): number {
  return member.roles.highest.position;
}

/**
 * Role hierarchy: a moderator can't act on someone with an equal or higher
 * role (unless they're the server owner), and the bot can't act on someone
 * with a role equal to or higher than its own highest role.
 */
export function canActOn(actor: GuildMember, target: GuildMember): PermissionCheckResult {
  if (actor.id === target.id) {
    return { allowed: false, reason: "You can't target yourself." };
  }
  if (target.id === actor.guild.ownerId) {
    return { allowed: false, reason: "You can't act on the server owner." };
  }
  if (actor.id !== actor.guild.ownerId && highestRolePosition(actor) <= highestRolePosition(target)) {
    return { allowed: false, reason: "You can't act on someone with an equal or higher role than you." };
  }
  return { allowed: true };
}

export function botCanActOn(botMember: GuildMember, target: GuildMember): PermissionCheckResult {
  if (highestRolePosition(botMember) <= highestRolePosition(target)) {
    return { allowed: false, reason: "My highest role isn't above that member's — I can't act on them." };
  }
  return { allowed: true };
}

/**
 * Can this role safely be handed out by a reaction-role panel? Checked once
 * when an admin adds it as an option (and re-checked defensively at assign
 * time, since positions can change afterward).
 */
export function canAssignRole(botMember: GuildMember, role: Role): PermissionCheckResult {
  if (role.managed) {
    return { allowed: false, reason: "That role is managed by an integration (e.g. a bot's own role) and can't be assigned manually." };
  }
  if (role.id === role.guild.id) {
    return { allowed: false, reason: "The @everyone role can't be used here." };
  }
  if (botMember.roles.highest.position <= role.position) {
    return { allowed: false, reason: "My highest role isn't above that role — move my role above it in Server Settings → Roles first." };
  }
  return { allowed: true };
}

/**
 * Per-module permission override for invite bonus commands (/invite-add,
 * /invite-remove, /invite-reset). If the invites module's
 * `bonus_permission_role_ids` config is empty, this just falls back to the
 * command's own "moderator" tier (already enforced centrally); if it's set,
 * only admins or members with one of those roles may use these commands —
 * even a plain moderator role doesn't qualify on its own.
 */
export async function canManageInviteBonuses(interaction: ChatInputCommandInteraction): Promise<PermissionCheckResult> {
  if (!interaction.inGuild() || !interaction.member) {
    return { allowed: false, reason: "This command can only be used in a server." };
  }
  const member = interaction.member as GuildMember;

  let bonusRoleIds: string[] = [];
  try {
    const moduleConfig = await api.getModule(interaction.guildId!, "invites");
    const raw = moduleConfig.config?.bonus_permission_role_ids;
    if (Array.isArray(raw)) bonusRoleIds = raw.filter((id): id is string => typeof id === "string");
  } catch (err) {
    logger.warn({ err, guildId: interaction.guildId }, "Failed to load invite bonus permission config");
  }

  if (bonusRoleIds.length === 0) return { allowed: true };

  const staffRoles = await getStaffRoles(interaction.guildId!);
  const isAdmin = memberHasTier(member, staffRoles, "admin");
  const hasBonusRole = member.roles.cache.some((r) => bonusRoleIds.includes(r.id));
  if (!isAdmin && !hasBonusRole) {
    return { allowed: false, reason: "You need a role configured for invite bonus management to use this command." };
  }
  return { allowed: true };
}
