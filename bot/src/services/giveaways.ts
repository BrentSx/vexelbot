import { ChannelType, EmbedBuilder, type Guild } from "discord.js";

import { api, type Giveaway, type GiveawayLeaderboardEntry } from "./apiClient.js";
import { logger } from "../utils/logger.js";

const MEDALS = ["\u{1F947}", "\u{1F948}", "\u{1F949}"]; // gold, silver, bronze
const GOLD = 0xf1c40f;
const GREEN = 0x57f287;

function unixTimestamp(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

function formatLeaderboard(entries: GiveawayLeaderboardEntry[]): string {
  if (entries.length === 0) return "_No invites tracked yet — be the first!_";
  return entries
    .map((e, i) => {
      const rankLabel = MEDALS[i] ?? `**#${i + 1}**`;
      return `${rankLabel} <@${e.user_id}> — **${e.invite_count}** invite${e.invite_count === 1 ? "" : "s"}`;
    })
    .join("\n");
}

export function buildStartEmbed(giveaway: Giveaway): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(GOLD)
    .setTitle("\u{1F389} Invite Giveaway Started!")
    .setDescription(
      `**Prize:** ${giveaway.prize}\n\n` +
        `Invite the most people before <t:${unixTimestamp(giveaway.ends_at)}:F> (<t:${unixTimestamp(giveaway.ends_at)}:R>) to win!\n\n` +
        "Don't have a personal invite link yet? Run `/invite-create` to get one — every real join through it counts " +
        "(joins that leave quickly don't)."
    )
    .setFooter({ text: `Giveaway #${giveaway.id}` })
    .setTimestamp(new Date(giveaway.started_at));
}

export function buildLeaderboardEmbed(giveaway: Giveaway, entries: GiveawayLeaderboardEntry[]): EmbedBuilder {
  const ended = giveaway.status !== "active";
  return new EmbedBuilder()
    .setColor(GOLD)
    .setTitle("\u{1F3C6} Giveaway Leaderboard")
    .setDescription(`**Prize:** ${giveaway.prize}`)
    .addFields(
      {
        name: ended ? "Ended" : "Ends",
        value: `<t:${unixTimestamp(giveaway.ends_at)}:R>`,
        inline: true,
      },
      { name: "Entries", value: String(entries.length), inline: true },
      { name: "Standings", value: formatLeaderboard(entries) }
    )
    .setFooter({ text: `Giveaway #${giveaway.id}` })
    .setTimestamp();
}

export function buildWinnerEmbed(giveaway: Giveaway, finalLeaderboard: GiveawayLeaderboardEntry[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(GREEN)
    .setTitle("\u{1F389} Giveaway Ended!")
    .addFields({ name: "Prize", value: giveaway.prize, inline: true });

  if (giveaway.winner_id) {
    embed.addFields({
      name: "Winner",
      value: `\u{1F3C6} <@${giveaway.winner_id}> with **${giveaway.winner_invite_count}** invite${giveaway.winner_invite_count === 1 ? "" : "s"}!`,
      inline: true,
    });
  } else {
    embed.addFields({ name: "Winner", value: "No valid entries — no winner this time.", inline: true });
  }

  if (finalLeaderboard.length > 0) {
    embed.addFields({ name: "Final standings", value: formatLeaderboard(finalLeaderboard) });
  }

  embed.setFooter({ text: `Giveaway #${giveaway.id}` }).setTimestamp();
  return embed;
}

async function announceWinner(guild: Guild, giveaway: Giveaway, leaderboard: GiveawayLeaderboardEntry[]): Promise<void> {
  if (!giveaway.channel_id) return;
  const channel = await guild.channels.fetch(String(giveaway.channel_id)).catch(() => null);
  if (!channel || channel.type !== ChannelType.GuildText) return;

  await channel
    .send({ embeds: [buildWinnerEmbed(giveaway, leaderboard)] })
    .catch((err) => logger.warn({ err, guildId: guild.id }, "Failed to post giveaway winner announcement"));
}

/**
 * Called periodically (see giveawayScheduler.ts) and once on startup. Ends
 * whichever giveaway has passed its timer and announces the winner, so a
 * giveaway finishes even if nobody runs /giveaway-end and even across a
 * bot restart near the deadline.
 */
export async function checkAndFinalizeExpiredGiveaway(guild: Guild): Promise<void> {
  let expiring: Giveaway | null;
  try {
    expiring = await api.getExpiringGiveaway(guild.id);
  } catch (err) {
    logger.warn({ err, guildId: guild.id }, "Failed to check for an expiring giveaway");
    return;
  }
  if (!expiring) return;

  try {
    const result = await api.endGiveaway(expiring.id);
    await announceWinner(guild, result.giveaway, result.leaderboard);
  } catch (err) {
    logger.error({ err, guildId: guild.id, giveawayId: expiring.id }, "Failed to auto-end an expired giveaway");
  }
}
