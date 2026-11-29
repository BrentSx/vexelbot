import type { Message } from "discord.js";

import { api } from "./apiClient.js";

export const COMMANDS_ONLY_MODULE = "commandsonly";

export function getChannelIds(config: Record<string, unknown> | undefined): string[] {
  const raw = (config?.channel_ids as (number | string)[] | undefined) ?? [];
  return raw.map(String);
}

/**
 * Deletes any non-bot message posted in a channel that's been marked
 * commands-only. Slash commands never produce a message from the invoker
 * (that's an interaction, not a MESSAGE_CREATE), so this only ever catches
 * plain chat — exactly what "commands only" means.
 */
export async function enforceCommandsOnly(message: Message): Promise<void> {
  if (!message.guildId || message.author.bot) return;

  const module = await api.getModule(message.guildId, COMMANDS_ONLY_MODULE);
  if (!module.enabled) return;

  const channelIds = getChannelIds(module.config);
  if (!channelIds.includes(message.channelId)) return;

  await message.delete().catch(() => {});
}
