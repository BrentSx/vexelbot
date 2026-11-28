import type { ChatInputCommandInteraction, SlashCommandBuilder, SlashCommandOptionsOnlyBuilder } from "discord.js";

import type { NexusClient } from "./client.js";

export type CommandPermission = "admin" | "moderator" | "any";

export interface Command {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder;
  /** Permission tier required to run this command; checked by the permission middleware. */
  permission: CommandPermission;
  /** Set automatically by the loader from the command's folder name (e.g. "moderation"); used to group /help. */
  category?: string;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}

export interface EventHandler {
  name: string;
  once?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  execute: (client: NexusClient, ...args: any[]) => Promise<void> | void;
}
