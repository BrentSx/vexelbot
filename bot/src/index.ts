import { createClient } from "./client.js";
import { config } from "./config.js";
import { loadCommands } from "./loaders/commands.js";
import { loadEvents } from "./loaders/events.js";
import { stopGiveawayScheduler } from "./services/giveawayScheduler.js";
import { logger } from "./utils/logger.js";

async function main() {
  const client = createClient();

  await loadCommands(client);
  await loadEvents(client);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}, shutting down gracefully...`);
    try {
      stopGiveawayScheduler();
      await client.destroy();
      logger.info("Disconnected from Vexel gateway cleanly.");
    } catch (err) {
      logger.error({ err }, "Error during shutdown");
    } finally {
      process.exit(0);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("unhandledRejection", (err) => logger.error({ err }, "Unhandled promise rejection"));
  process.on("uncaughtException", (err) => logger.error({ err }, "Uncaught exception"));

  await client.login(config.vexel.token);
}

main().catch((err) => {
  logger.error({ err }, "Fatal error starting NEXUS bot");
  process.exit(1);
});
