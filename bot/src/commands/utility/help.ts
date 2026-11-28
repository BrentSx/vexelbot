import { EmbedBuilder, SlashCommandBuilder } from "discord.js";

import type { NexusClient } from "../../client.js";
import type { Command } from "../../types.js";

const PERMISSION_LABEL: Record<string, string> = {
  any: "Everyone",
  moderator: "Moderator",
  admin: "Administrator",
};

function buildOverviewEmbed(client: NexusClient): EmbedBuilder {
  const byCategory = new Map<string, Command[]>();
  for (const command of client.commands.values()) {
    const category = command.category ?? "Other";
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category)!.push(command);
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("\u{1F4D6} NEXUS Commands")
    .setDescription("Use `/help command:<name>` for details on a specific command.")
    .setFooter({ text: `${client.commands.size} command(s) total` });

  for (const category of [...byCategory.keys()].sort()) {
    const commands = byCategory.get(category)!.sort((a, b) => a.data.name.localeCompare(b.data.name));
    const value = commands.map((c) => `\`/${c.data.name}\` — ${c.data.description}`).join("\n");
    embed.addFields({ name: category, value });
  }

  return embed;
}

function buildCommandDetailEmbed(command: Command): EmbedBuilder {
  const json = command.data.toJSON();
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`/${json.name}`)
    .setDescription(json.description ?? "No description.")
    .addFields({ name: "Who can use it", value: PERMISSION_LABEL[command.permission] ?? command.permission, inline: true });

  if (command.category) embed.addFields({ name: "Category", value: command.category, inline: true });

  const options = json.options ?? [];
  if (options.length > 0) {
    const value = options
      .map((o) => `\`${o.name}\`${o.required ? " (required)" : ""} — ${o.description}`)
      .join("\n");
    embed.addFields({ name: "Options", value });
  }

  return embed;
}

const command: Command = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("List every command, or get details on one")
    .addStringOption((o) => o.setName("command").setDescription("Command name to get details on")) as SlashCommandBuilder,
  permission: "any",

  async execute(interaction) {
    const client = interaction.client as NexusClient;
    const requested = interaction.options.getString("command")?.replace(/^\//, "").toLowerCase();

    if (!requested) {
      await interaction.reply({ embeds: [buildOverviewEmbed(client)] });
      return;
    }

    const found = client.commands.get(requested);
    if (!found) {
      await interaction.reply(`No command named \`${requested}\`. Run \`/help\` with no options to see the full list.`);
      return;
    }

    await interaction.reply({ embeds: [buildCommandDetailEmbed(found)] });
  },
};

export default command;
