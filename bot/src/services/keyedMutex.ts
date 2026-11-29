/**
 * Serializes async work per key. Used to stop near-simultaneous joins in the
 * same guild from both reading the same stale invite-uses snapshot and
 * mis-crediting (or double-crediting) an invite.
 */
export class KeyedMutex {
  private queues = new Map<string, Promise<void>>();

  async run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve();
    let result: T;
    let error: unknown;
    let failed = false;

    const current = previous.then(async () => {
      try {
        result = await fn();
      } catch (err) {
        failed = true;
        error = err;
      }
    });

    this.queues.set(key, current);
    await current;

    if (failed) throw error;
    return result!;
  }
}

export const guildInviteMutex = new KeyedMutex();

/** Serializes role-panel interactions per (guild, user, group) so a double-click
 * can't race itself into two role mutations or two assignment-log rows. */
export const rolePanelMutex = new KeyedMutex();
