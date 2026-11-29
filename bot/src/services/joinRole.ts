import type { GuildMember } from "discord.js";

import { api } from "./apiClient.js";

export const JOIN_ROLE_MODULE = "joinrole";

/** Reads the configured join role (if any) and gives it to a newly-joined
 * member. Lets errors propagate — the caller (guildMemberAdd) wraps this in
 * its own try/catch so a failure here can't block invite tracking. */
export async function applyJoinRole(member: GuildMember): Promise<void> {
  const module = await api.getModule(member.guild.id, JOIN_ROLE_MODULE);
  if (!module.enabled) return;

  const roleId = module.config?.role_id;
  if (typeof roleId !== "number" && typeof roleId !== "string") return;

  await member.roles.add(String(roleId));
}
