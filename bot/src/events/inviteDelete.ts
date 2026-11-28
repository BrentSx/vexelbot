import type { Invite } from "discord.js";

import { handleInviteDelete } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";

const event: EventHandler = {
  name: "inviteDelete",
  async execute(_client, invite: Invite) {
    await handleInviteDelete(invite);
  },
};

export default event;
