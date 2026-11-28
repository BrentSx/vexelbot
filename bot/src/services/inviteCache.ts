/**
 * Per-guild in-memory cache of invite code -> use count, hydrated from
 * guild.invites.fetch() and kept current by inviteCreate/inviteDelete events
 * and by every join. This is the "before" snapshot that join diffing
 * compares against; the database (see apiClient's invite endpoints) is a
 * separate, persisted mirror used for /invite-info and surviving restarts,
 * not the live diffing source.
 */
const cache = new Map<string, Map<string, number>>();

export function setGuildInvites(guildId: string, uses: Map<string, number>): void {
  cache.set(guildId, new Map(uses));
}

export function getGuildInvitesSnapshot(guildId: string): Map<string, number> {
  return new Map(cache.get(guildId) ?? []);
}

export function upsertCachedInvite(guildId: string, code: string, uses: number): void {
  if (!cache.has(guildId)) cache.set(guildId, new Map());
  cache.get(guildId)!.set(code, uses);
}

export function removeCachedInvite(guildId: string, code: string): void {
  cache.get(guildId)?.delete(code);
}

/**
 * Pure diff: given the "before" uses map and the current list of invites,
 * returns the code whose uses count increased, or null if none did (e.g.
 * the member joined without using a trackable invite, or multiple joins
 * landed in the same tick and a later one already claimed it).
 */
export function findIncrementedCode(before: Map<string, number>, current: { code: string; uses: number }[]): string | null {
  for (const invite of current) {
    const priorUses = before.get(invite.code) ?? 0;
    if (invite.uses > priorUses) return invite.code;
  }
  return null;
}
