import type { Invite } from "discord.js";

import { handleInviteCreate } from "../services/inviteTracking.js";
import type { EventHandler } from "../types.js";

const event: EventHandler = {
  name: "inviteCreate",
  async execute(_client, invite: Invite) {
    await handleInviteCreate(invite);
  },
};

export default event;
