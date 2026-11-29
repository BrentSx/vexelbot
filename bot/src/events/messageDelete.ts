import type { Message, PartialMessage } from "discord.js";

import { api } from "../services/apiClient.js";
import type { EventHandler } from "../types.js";
import { logger } from "../utils/logger.js";

const event: EventHandler = {
  name: "messageDelete",
  async execute(_client, message: Message | PartialMessage) {
    if (!message.guildId) return;
    try {
      const panel = await api.getRolePanelByMessage(message.guildId, message.id).catch(() => null);
      if (!panel || panel.status === "missing") return;
      await api.updateRolePanel(panel.id, { status: "missing" });
      logger.info({ guildId: message.guildId, panelId: panel.id }, "Role panel message was deleted — marked panel as missing");
    } catch (err) {
      logger.error({ err, guildId: message.guildId, messageId: message.id }, "Failed to check deleted message against role panels");
    }
  },
};

export default event;
