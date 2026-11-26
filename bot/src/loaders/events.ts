import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { NexusClient } from "../client.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const EVENTS_DIR = join(__dirname, "..", "events");

export async function loadEvents(client: NexusClient): Promise<void> {
  const files = readdirSync(EVENTS_DIR).filter((f) => (f.endsWith(".js") || f.endsWith(".ts")) && !f.endsWith(".test.ts"));

  for (const file of files) {
    const mod = (await import(pathToFileURL(join(EVENTS_DIR, file)).href)) as { default?: EventHandler };
    const event = mod.default;

    if (!event?.name || !event?.execute) {
      logger.warn(`Skipping malformed event file: ${file}`);
      continue;
    }

    const handler = (...args: unknown[]) => event.execute(client, ...args);
    if (event.once) {
      client.once(event.name, handler);
    } else {
      client.on(event.name, handler);
    }
  }

  logger.info(`Loaded ${files.length} event handler(s)`);
}
