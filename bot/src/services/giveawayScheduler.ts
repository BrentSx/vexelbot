import type { Client } from "discord.js";

import { checkAndFinalizeExpiredGiveaway } from "./giveaways.js";
import { logger } from "../utils/logger.js";

const CHECK_INTERVAL_MS = 60_000;

let timer: NodeJS.Timeout | undefined;

async function checkAllGuilds(client: Client): Promise<void> {
  for (const guild of client.guilds.cache.values()) {
    await checkAndFinalizeExpiredGiveaway(guild);
  }
}

/** Starts the periodic "has any giveaway's timer run out?" check. Safe to call once on clientReady. */
export function startGiveawayScheduler(client: Client): void {
  if (timer) return;

  // Catch anything that expired while the bot was offline, then settle into the regular interval.
  checkAllGuilds(client).catch((err) => logger.error({ err }, "Initial giveaway expiry check failed"));

  timer = setInterval(() => {
    checkAllGuilds(client).catch((err) => logger.error({ err }, "Periodic giveaway expiry check failed"));
  }, CHECK_INTERVAL_MS);
}

export function stopGiveawayScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = undefined;
  }
}
