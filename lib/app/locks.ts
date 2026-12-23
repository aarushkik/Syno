/** Makes sure only one tab works on a thing at a time. A closed tab lets go by itself. */
export interface Locks {
  /** Runs the work while holding the lock. Returns false, without running it, if another tab holds it. */
  tryRun(name: string, work: () => Promise<void>): Promise<boolean>;
  isHeld(name: string): Promise<boolean>;
  /** Resolves when nobody holds the lock. */
  whenFree(name: string): Promise<void>;
}

type Manager = { request(name: string, options: { ifAvailable?: boolean }, run: (lock: unknown) => Promise<void>): Promise<void> };

export function createLocks(manager: Manager | undefined): Locks {
  // Very old browsers have no locks. Then each tab works alone, as before.
  if (!manager) return { tryRun: async (_n, work) => (await work(), true), isHeld: async () => false, whenFree: async () => {} };
  return {
    async tryRun(name, work) {
      let ran = false;
      await manager.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        ran = true;
        await work();
      });
      return ran;
    },
    async isHeld(name) {
      let held = false;
      await manager.request(name, { ifAvailable: true }, async (lock) => { held = !lock; });
      return held;
    },
    whenFree: (name) => manager.request(name, {}, async () => {}),
  };
}

export const browserLocks = () =>
  createLocks(typeof navigator !== "undefined" && navigator.locks ? (navigator.locks as unknown as Manager) : undefined);
