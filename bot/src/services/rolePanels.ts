import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type Guild,
  type GuildMember,
  MessageFlags,
  parseEmoji,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  type ButtonInteraction,
  type StringSelectMenuInteraction,
  type Message,
  type MessageReaction,
  type PartialMessageReaction,
  type User,
  type PartialUser,
} from "discord.js";

import { api, type RoleOption, type RolePanelWithDetails } from "./apiClient.js";
import { rolePanelMutex } from "./keyedMutex.js";
import { logger } from "../utils/logger.js";

const BUTTON_CUSTOM_ID_PREFIX = "rr:btn:";
const SELECT_CUSTOM_ID_PREFIX = "rr:sel:";

export function buttonCustomId(optionId: number): string {
  return `${BUTTON_CUSTOM_ID_PREFIX}${optionId}`;
}

export function selectCustomId(groupId: number): string {
  return `${SELECT_CUSTOM_ID_PREFIX}${groupId}`;
}

export function isRoleButtonCustomId(customId: string): boolean {
  return customId.startsWith(BUTTON_CUSTOM_ID_PREFIX);
}

export function isRoleSelectCustomId(customId: string): boolean {
  return customId.startsWith(SELECT_CUSTOM_ID_PREFIX);
}

function parseIdSuffix(customId: string, prefix: string): number | null {
  const raw = customId.slice(prefix.length);
  const id = Number(raw);
  return Number.isInteger(id) ? id : null;
}

const BUTTON_STYLE_MAP: Record<string, ButtonStyle> = {
  primary: ButtonStyle.Primary,
  secondary: ButtonStyle.Secondary,
  success: ButtonStyle.Success,
  danger: ButtonStyle.Danger,
};

/** `.setEmoji()` on builders requires a resolved {name, id?, animated?}
 * object, not a raw string — discord.js's own parseEmoji does that parsing
 * for both unicode ("😀") and custom ("<:name:id>") emoji. */
function toComponentEmoji(raw: string): { name?: string; id?: string; animated?: boolean } | null {
  const parsed = parseEmoji(raw);
  if (!parsed || (!parsed.name && !parsed.id)) return null;
  return { name: parsed.name ?? undefined, id: parsed.id ?? undefined, animated: parsed.animated ?? undefined };
}

/** Stable key for matching a stored option emoji against a live MessageReaction's emoji. */
function emojiKey(raw: string): string {
  const parsed = parseEmoji(raw);
  return parsed?.id ?? parsed?.name ?? raw;
}

function reactionEmojiKey(reaction: MessageReaction | PartialMessageReaction): string {
  return reaction.emoji.id ?? reaction.emoji.name ?? "";
}

function parseColor(color: unknown): number | undefined {
  if (typeof color !== "string" || color.length === 0) return undefined;
  const parsed = parseInt(color.replace(/^#/, ""), 16);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function buildPanelEmbed(panel: RolePanelWithDetails): EmbedBuilder {
  const cfg = (panel.embed_config ?? {}) as {
    title?: string;
    description?: string;
    color?: string;
    footer?: string;
    thumbnail_url?: string;
    image_url?: string;
  };

  const embed = new EmbedBuilder().setTitle(cfg.title ?? panel.name).setColor(parseColor(cfg.color) ?? 0x5865f2);

  const description = cfg.description ?? panel.description ?? undefined;
  if (description) embed.setDescription(description);
  if (cfg.footer) embed.setFooter({ text: cfg.footer });
  if (cfg.thumbnail_url) embed.setThumbnail(cfg.thumbnail_url);
  if (cfg.image_url) embed.setImage(cfg.image_url);

  // Reaction groups have no visible components, so list what each emoji does.
  for (const group of panel.groups.filter((g) => g.interaction_type === "reaction")) {
    const options = group.options.filter((o) => o.enabled);
    if (options.length === 0) continue;
    const value = options
      .map((o) => `${o.emoji ?? "•"} — <@&${o.role_id}>${o.description ? ` — ${o.description}` : ""}`)
      .join("\n");
    embed.addFields({ name: group.name, value });
  }

  return embed;
}

/** Discord allows at most 5 action rows per message; callers should check
 * this before publishing and tell the admin to split the panel if it's over. */
export function buildPanelComponents(panel: RolePanelWithDetails): ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];

  for (const group of panel.groups) {
    const options = group.options.filter((o) => o.enabled);
    if (options.length === 0) continue;

    if (group.interaction_type === "button") {
      for (let i = 0; i < options.length; i += 5) {
        const row = new ActionRowBuilder<ButtonBuilder>();
        for (const option of options.slice(i, i + 5)) {
          const button = new ButtonBuilder()
            .setCustomId(buttonCustomId(option.id))
            .setLabel(option.label)
            .setStyle(BUTTON_STYLE_MAP[option.style ?? "secondary"] ?? ButtonStyle.Secondary);
          const emoji = option.emoji ? toComponentEmoji(option.emoji) : null;
          if (emoji) button.setEmoji(emoji);
          row.addComponents(button);
        }
        rows.push(row as ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>);
      }
    } else if (group.interaction_type === "dropdown") {
      const isExclusive = group.selection_mode === "exclusive";
      const menu = new StringSelectMenuBuilder()
        .setCustomId(selectCustomId(group.id))
        .setPlaceholder(group.name)
        .setMinValues(isExclusive ? 0 : (group.min_selections ?? 0))
        .setMaxValues(isExclusive ? 1 : Math.min(group.max_selections ?? options.length, options.length));

      for (const option of options) {
        const menuOption = new StringSelectMenuOptionBuilder().setLabel(option.label).setValue(String(option.id));
        if (option.description) menuOption.setDescription(option.description);
        const emoji = option.emoji ? toComponentEmoji(option.emoji) : null;
        if (emoji) menuOption.setEmoji(emoji);
        menu.addOptions(menuOption);
      }
      rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu) as ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>);
    }
    // Reaction groups render as embed fields (above) plus live emoji
    // reactions added to the message after it's sent — no component here.
  }

  return rows;
}

/** Every emoji configured on a panel's reaction-type groups, in the raw form
 * passed to /rolepanel-add-option — suitable for Message#react(). */
export function reactionEmojisToApply(panel: RolePanelWithDetails): string[] {
  return panel.groups
    .filter((g) => g.interaction_type === "reaction")
    .flatMap((g) => g.options.filter((o) => o.enabled && o.emoji).map((o) => o.emoji as string));
}

/**
 * Adds any configured reaction-group emoji the bot hasn't already reacted
 * with. Deliberately one-directional: removing a reaction-role option later
 * doesn't strip its emoji glyph from a republished message, since removing a
 * whole reaction removes it for every member who added it, with no per-user
 * event to cascade into revoking the role — known limitation, documented in
 * the README, rather than risking a silent mass role change.
 */
export async function applyMissingReactions(message: Message, emojis: string[]): Promise<void> {
  for (const emoji of emojis) {
    const key = emojiKey(emoji);
    const existing = message.reactions.cache.find((r) => emojiKey(r.emoji.id ?? r.emoji.name ?? "") === key);
    if (existing?.me) continue;
    await message.react(emoji).catch(() => {});
  }
}

async function logAssignment(
  guild: Guild,
  panel: RolePanelWithDetails,
  userId: string,
  changes: { roleId: number; action: "added" | "removed" }[]
): Promise<void> {
  if (changes.length === 0) return;
  try {
    const settings = await api.getRolePanelSettings(guild.id);
    if (!settings.logging_channel_id) return;
    const channel = await guild.channels.fetch(String(settings.logging_channel_id)).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    const optionByRole = new Map<number, RoleOption>();
    for (const group of panel.groups) for (const option of group.options) optionByRole.set(option.role_id, option);

    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle("Reaction Role Updated").setTimestamp();
    for (const change of changes) {
      const option = optionByRole.get(change.roleId);
      embed.addFields({
        name: change.action === "added" ? "Role Added" : "Role Removed",
        value: `Member: <@${userId}>\nRole: <@&${change.roleId}>${option ? ` (${option.label})` : ""}\nPanel: ${panel.name}`,
      });
    }
    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.warn({ err, guildId: guild.id }, "Failed to post role-assignment log");
  }
}

async function applyRoleChanges(member: GuildMember, toAdd: number[], toRemove: number[]): Promise<string | null> {
  try {
    if (toAdd.length > 0) await member.roles.add(toAdd.map(String));
    if (toRemove.length > 0) await member.roles.remove(toRemove.map(String));
    return null;
  } catch (err) {
    logger.error({ err, memberId: member.id, toAdd, toRemove }, "Failed to apply role panel role change");
    return "I couldn't update your roles — I may be missing permission, or my role may be below the one being assigned.";
  }
}

export async function handleRoleButtonClick(interaction: ButtonInteraction): Promise<void> {
  const optionId = parseIdSuffix(interaction.customId, BUTTON_CUSTOM_ID_PREFIX);
  if (optionId === null || !interaction.inGuild() || !interaction.member) {
    await interaction.reply({ content: "This button isn't configured correctly.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const member = interaction.member as GuildMember;

  await rolePanelMutex.run(`${interaction.guildId}:${member.id}:btn:${optionId}`, async () => {
    const memberRoleIds = member.roles.cache.map((r) => Number(r.id));
    const result = await api.toggleRoleOption(optionId, { user_id: Number(member.id), member_role_ids: memberRoleIds });

    if (result.blocked) {
      await interaction.editReply(result.message);
      return;
    }

    const failure = await applyRoleChanges(member, result.to_add, result.to_remove);
    await interaction.editReply(failure ?? result.message);
    if (failure) return;

    const panel = await api.getRolePanelByMessage(interaction.guildId!, interaction.message.id).catch(() => null);
    if (panel) {
      const changes = [
        ...result.to_add.map((roleId) => ({ roleId, action: "added" as const })),
        ...result.to_remove.map((roleId) => ({ roleId, action: "removed" as const })),
      ];
      await logAssignment(interaction.guild!, panel, member.id, changes);
    }
  });
}

export async function handleRoleSelectMenu(interaction: StringSelectMenuInteraction): Promise<void> {
  const groupId = parseIdSuffix(interaction.customId, SELECT_CUSTOM_ID_PREFIX);
  if (groupId === null || !interaction.inGuild() || !interaction.member) {
    await interaction.reply({ content: "This menu isn't configured correctly.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const member = interaction.member as GuildMember;

  await rolePanelMutex.run(`${interaction.guildId}:${member.id}:sel:${groupId}`, async () => {
    const memberRoleIds = member.roles.cache.map((r) => Number(r.id));
    const selectedOptionIds = interaction.values.map(Number).filter(Number.isInteger);
    const result = await api.selectRoleGroup(groupId, {
      user_id: Number(member.id),
      member_role_ids: memberRoleIds,
      selected_option_ids: selectedOptionIds,
    });

    if (result.blocked) {
      await interaction.editReply(result.message);
      return;
    }

    const failure = await applyRoleChanges(member, result.to_add, result.to_remove);
    await interaction.editReply(failure ?? result.message);
    if (failure) return;

    const panel = await api.getRolePanelByMessage(interaction.guildId!, interaction.message.id).catch(() => null);
    if (panel) {
      const changes = [
        ...result.to_add.map((roleId) => ({ roleId, action: "added" as const })),
        ...result.to_remove.map((roleId) => ({ roleId, action: "removed" as const })),
      ];
      await logAssignment(interaction.guild!, panel, member.id, changes);
    }
  });
}

async function resolveReactionContext(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser
): Promise<{ guild: Guild; member: GuildMember; panel: RolePanelWithDetails } | null> {
  if (user.bot) return null;
  const message = reaction.message.partial ? await reaction.message.fetch().catch(() => null) : reaction.message;
  if (!message?.guild) return null;

  const panel = await api.getRolePanelByMessage(message.guild.id, message.id).catch(() => null);
  if (!panel || panel.status !== "published") return null;

  const member = await message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return null;

  return { guild: message.guild, member, panel };
}

export async function handleRoleReactionAdd(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser
): Promise<void> {
  const context = await resolveReactionContext(reaction, user);
  if (!context) return;
  const { guild, member, panel } = context;

  const key = emojiKey(reaction.emoji.id ?? reaction.emoji.name ?? "");
  const group = panel.groups.find((g) => g.interaction_type === "reaction" && g.options.some((o) => o.enabled && emojiKey(o.emoji ?? "") === key));
  const option = group?.options.find((o) => o.enabled && emojiKey(o.emoji ?? "") === key);
  if (!group || !option) return;

  await rolePanelMutex.run(`${guild.id}:${member.id}:react:${group.id}`, async () => {
    const memberRoleIds = member.roles.cache.map((r) => Number(r.id));
    // "add" direction: an add event only ever grants, never flips an
    // already-held role back off (unlike a button, which toggles).
    const result = await api.toggleRoleOption(option.id, {
      user_id: Number(member.id),
      member_role_ids: memberRoleIds,
      direction: "add",
    });
    if (result.blocked) {
      // Can't reply to a reaction — undo it instead, since we're refusing the change.
      await reaction.users.remove(member.id).catch(() => {});
      return;
    }

    const failure = await applyRoleChanges(member, result.to_add, result.to_remove);
    if (failure) {
      await reaction.users.remove(member.id).catch(() => {});
      return;
    }

    // Exclusive groups: the API already computed which sibling role(s) to
    // drop (to_remove) and we've applied that in Discord above — now tidy up
    // the message by dropping this member's reaction(s) for those, which
    // will separately cascade into a plain "remove" no-op (the role's
    // already gone by the time that event is handled).
    for (const removedRoleId of result.to_remove) {
      const removedOption = group.options.find((o) => o.role_id === removedRoleId);
      if (!removedOption?.emoji) continue;
      const key2 = emojiKey(removedOption.emoji);
      const live = reaction.message.reactions.cache.find((r) => emojiKey(r.emoji.id ?? r.emoji.name ?? "") === key2);
      if (live) await live.users.remove(member.id).catch(() => {});
    }

    const changes = [
      ...result.to_add.map((roleId) => ({ roleId, action: "added" as const })),
      ...result.to_remove.map((roleId) => ({ roleId, action: "removed" as const })),
    ];
    await logAssignment(guild, panel, member.id, changes);
  });
}

export async function handleRoleReactionRemove(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser
): Promise<void> {
  const context = await resolveReactionContext(reaction, user);
  if (!context) return;
  const { guild, member, panel } = context;

  const key = emojiKey(reaction.emoji.id ?? reaction.emoji.name ?? "");
  const group = panel.groups.find((g) => g.interaction_type === "reaction" && g.options.some((o) => o.enabled && emojiKey(o.emoji ?? "") === key));
  const option = group?.options.find((o) => o.enabled && emojiKey(o.emoji ?? "") === key);
  if (!group || !option) return;

  await rolePanelMutex.run(`${guild.id}:${member.id}:react:${group.id}`, async () => {
    const memberRoleIds = member.roles.cache.map((r) => Number(r.id));
    // "remove" direction: only ever revokes; if the member never held the
    // role (e.g. this is the cascade from a cleanup removal above, or the
    // API already blocked the original add) this is correctly a no-op.
    // Known UX limitation: if a min-selections floor blocks the removal,
    // there's no way to restore the reaction the member just removed.
    const result = await api.toggleRoleOption(option.id, {
      user_id: Number(member.id),
      member_role_ids: memberRoleIds,
      direction: "remove",
    });
    if (result.blocked) return;

    const failure = await applyRoleChanges(member, result.to_add, result.to_remove);
    if (failure) return;
    const changes = [
      ...result.to_add.map((roleId) => ({ roleId, action: "added" as const })),
      ...result.to_remove.map((roleId) => ({ roleId, action: "removed" as const })),
    ];
    await logAssignment(guild, panel, member.id, changes);
  });
}
