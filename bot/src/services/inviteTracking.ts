import {
  ChannelType,
  EmbedBuilder,
  type Guild,
  type GuildMember,
  type Invite,
  type PartialGuildMember,
  type TextChannel,
} from "discord.js";

import { api, ApiError, type InviteJoinType } from "./apiClient.js";
import { findIncrementedCode, getGuildInvitesSnapshot, removeCachedInvite, setGuildInvites, upsertCachedInvite } from "./inviteCache.js";
import { guildInviteMutex } from "./keyedMutex.js";
import { logger } from "../utils/logger.js";

interface InviteModuleConfig {
  tracking_channel_id?: string;
  join_notifications?: boolean;
  leave_notifications?: boolean;
  leaderboard_enabled?: boolean;
}

async function getInviteConfig(guildId: string): Promise<InviteModuleConfig> {
  try {
    const module = await api.getModule(guildId, "invites");
    return module.config as InviteModuleConfig;
  } catch (err) {
    logger.warn({ err, guildId }, "Failed to load invites module config");
    return {};
  }
}

async function syncInviteToApi(guildId: string, invite: Invite): Promise<void> {
  try {
    await api.upsertInvite(guildId, invite.code, {
      inviter_id: invite.inviter?.id ? Number(invite.inviter.id) : null,
      uses: invite.uses ?? 0,
      max_uses: invite.maxUses ?? null,
      created_at: invite.createdAt?.toISOString() ?? null,
      expires_at: invite.expiresAt?.toISOString() ?? null,
    });
  } catch (err) {
    logger.warn({ err, guildId, code: invite.code }, "Failed to sync invite to NEXUS API");
  }
}

/** Fetches every current invite and seeds the in-memory cache + DB mirror. Call on clientReady and guildCreate. */
export async function hydrateGuildInvites(guild: Guild): Promise<void> {
  let invites;
  try {
    invites = await guild.invites.fetch();
  } catch (err) {
    // Missing "Manage Server" permission is the common case; fails open so
    // other guilds/startup still proceed.
    logger.warn({ err, guildId: guild.id }, "Failed to fetch guild invites (likely missing Manage Server)");
    return;
  }

  const uses = new Map<string, number>();
  for (const invite of invites.values()) {
    uses.set(invite.code, invite.uses ?? 0);
    await syncInviteToApi(guild.id, invite);
  }
  setGuildInvites(guild.id, uses);
}

export async function handleInviteCreate(invite: Invite): Promise<void> {
  if (!invite.guild) return;
  upsertCachedInvite(invite.guild.id, invite.code, invite.uses ?? 0);
  await syncInviteToApi(invite.guild.id, invite);
}

export async function handleInviteDelete(invite: Invite): Promise<void> {
  const guildId = invite.guild?.id;
  if (!guildId) return;
  removeCachedInvite(guildId, invite.code);
  try {
    await api.deleteInvite(guildId, invite.code);
  } catch (err) {
    logger.warn({ err, guildId, code: invite.code }, "Failed to delete invite from NEXUS API");
  }
}

async function sendJoinNotification(member: GuildMember, inviterId: string | null, code: string | null): Promise<void> {
  const cfg = await getInviteConfig(member.guild.id);
  if (!cfg.join_notifications || !cfg.tracking_channel_id) return;

  const channel = await member.guild.channels.fetch(cfg.tracking_channel_id).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText) return;

  const embed = new EmbedBuilder()
    .setColor(0x57f287)
    .setAuthor({ name: member.user.tag, iconURL: member.user.displayAvatarURL() })
    .setThumbnail(member.user.displayAvatarURL())
    .setTitle("Member joined")
    .addFields({ name: "Member count", value: String(member.guild.memberCount), inline: true })
    .setFooter({ text: `User ID: ${member.id}` })
    .setTimestamp();

  if (inviterId) {
    let inviterLine = `<@${inviterId}>`;
    try {
      const stats = await api.getInviteStats(member.guild.id, inviterId);
      inviterLine += ` (${stats.total} total invite(s))`;
    } catch {
      /* stats are a nice-to-have on the embed, not worth failing the notification over */
    }
    embed.addFields({ name: "Invited by", value: inviterLine, inline: true });
    if (code) embed.addFields({ name: "Invite code", value: code, inline: true });
  } else {
    embed.addFields({ name: "Invited by", value: "Unknown", inline: true });
  }

  await channel.send({ embeds: [embed] }).catch((err) => logger.warn({ err }, "Failed to send join notification"));
}

async function sendLeaveNotification(
  member: GuildMember | PartialGuildMember,
  inviterId: number | null,
  fake: boolean
): Promise<void> {
  const cfg = await getInviteConfig(member.guild.id);
  if (!cfg.leave_notifications || !cfg.tracking_channel_id) return;

  const channel = await member.guild.channels.fetch(cfg.tracking_channel_id).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText) return;

  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setAuthor({ name: member.user.tag, iconURL: member.user.displayAvatarURL() })
    .setThumbnail(member.user.displayAvatarURL())
    .setTitle("Member left")
    .setFooter({ text: `User ID: ${member.id}` })
    .setTimestamp();

  if (inviterId) {
    let activeLine = fake ? "flagged as fake (left quickly)" : "decreased by 1";
    try {
      const stats = await api.getInviteStats(member.guild.id, String(inviterId));
      activeLine += ` — now ${stats.active} active`;
    } catch {
      /* stats are a nice-to-have on the embed, not worth failing the notification over */
    }
    embed.addFields(
      { name: "Originally invited by", value: `<@${inviterId}>`, inline: true },
      { name: "Active invites", value: activeLine, inline: true }
    );
  } else {
    embed.addFields({ name: "Originally invited by", value: "Unknown" });
  }

  await channel.send({ embeds: [embed] }).catch((err) => logger.warn({ err }, "Failed to send leave notification"));
}

export async function handleMemberJoin(member: GuildMember): Promise<void> {
  await guildInviteMutex.run(member.guild.id, async () => {
    const before = getGuildInvitesSnapshot(member.guild.id);

    let inviterId: string | null = null;
    let code: string | null = null;
    let joinType: InviteJoinType = "unknown";

    try {
      const current = await member.guild.invites.fetch();
      const currentList = [...current.values()].map((i) => ({ code: i.code, uses: i.uses ?? 0 }));
      const incrementedCode = findIncrementedCode(before, currentList);

      // Refresh the cache to the latest snapshot regardless of whether a
      // match was found, so the next join compares against current reality.
      setGuildInvites(member.guild.id, new Map(currentList.map((i) => [i.code, i.uses])));

      if (incrementedCode) {
        code = incrementedCode;
        joinType = "normal";
        const invite = current.get(incrementedCode)!;
        inviterId = invite.inviter?.id ?? null;
        await syncInviteToApi(member.guild.id, invite);
      }
    } catch (err) {
      logger.warn({ err, guildId: member.guild.id }, "Failed to diff invites on member join");
    }

    try {
      await api.createInviteJoin({
        guild_id: Number(member.guild.id),
        member_id: Number(member.id),
        inviter_id: inviterId ? Number(inviterId) : null,
        invite_code: code,
        join_type: joinType,
      });
    } catch (err) {
      logger.error({ err, guildId: member.guild.id, memberId: member.id }, "Failed to record invite join");
      return;
    }

    await sendJoinNotification(member, inviterId, code);
  });
}

export async function handleMemberLeave(member: GuildMember | PartialGuildMember): Promise<void> {
  try {
    const join = await api.markInviteJoinLeft(member.guild.id, member.id);
    await sendLeaveNotification(member, join.inviter_id, join.fake);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return; // no tracked join for this member, nothing to do
    logger.error({ err, guildId: member.guild.id, memberId: member.id }, "Failed to mark invite join as left");
  }
}

/**
 * Returns the member's personal, reusable invite — the DB record is the
 * source of truth for "is this still theirs", not a live Vexel lookup
 * (avoids an extra request on every /invite-create call). Creates one (via
 * the bot's own Vexel REST call, not a new API route) if they don't have
 * one yet, or `regenerate` is set, deleting the old one first.
 */
export async function createOrGetPersonalInvite(
  member: GuildMember,
  channel: TextChannel,
  regenerate: boolean
): Promise<Invite> {
  if (!regenerate) {
    try {
      const existing = await api.getPersonalInvite(member.guild.id, member.id);
      const liveInvite = await member.guild.invites.fetch(existing.code).catch(() => null);
      if (liveInvite) return liveInvite;
      // The DB thought it was still active but Vexel doesn't have it (e.g. expired, or deleted
      // outside the bot) — fall through and mint a new one instead of handing back a dead link.
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) {
        logger.warn({ err, guildId: member.guild.id, userId: member.id }, "Failed to look up personal invite");
      }
    }
  } else {
    try {
      const existing = await api.getPersonalInvite(member.guild.id, member.id);
      await member.guild.invites.delete(existing.code, "Regenerating personal invite").catch(() => null);
      await api.deleteInvite(member.guild.id, existing.code).catch(() => null);
      removeCachedInvite(member.guild.id, existing.code);
    } catch {
      /* no existing personal invite to delete, nothing to clean up */
    }
  }

  const invite = await channel.createInvite({
    maxAge: 0,
    maxUses: 0,
    unique: true,
    reason: `Personal invite for ${member.user.tag}`,
  });
  upsertCachedInvite(member.guild.id, invite.code, invite.uses ?? 0);
  await syncInviteToApi(member.guild.id, invite);
  return invite;
}
