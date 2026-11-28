import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { NexusClient } from "../client.js";
import type { Command } from "../types.js";
import { logger } from "../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const COMMANDS_DIR = join(__dirname, "..", "commands");

export async function loadCommands(client: NexusClient): Promise<void> {
  const categories = readdirSync(COMMANDS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory());

  for (const category of categories) {
    const categoryDir = join(COMMANDS_DIR, category.name);
    const files = readdirSync(categoryDir).filter((f) => f.endsWith(".js") || f.endsWith(".ts"));

    for (const file of files) {
      if (file.endsWith(".test.ts")) continue;
      const mod = (await import(pathToFileURL(join(categoryDir, file)).href)) as { default?: Command };
      const command = mod.default;

      if (!command?.data || !command?.execute || !command?.permission) {
        logger.warn(`Skipping malformed command file: ${category.name}/${file}`);
        continue;
      }

      if (!command.category) command.category = formatCategoryName(category.name);
      client.commands.set(command.data.name, command);
    }
  }

  logger.info(`Loaded ${client.commands.size} command(s)`);
}

export function commandDefinitions(client: NexusClient) {
  return [...client.commands.values()].map((c) => c.data.toJSON());
}

function formatCategoryName(folderName: string): string {
  return folderName.charAt(0).toUpperCase() + folderName.slice(1);
}
