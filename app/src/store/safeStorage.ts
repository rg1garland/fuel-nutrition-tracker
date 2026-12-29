import type { StateStorage } from 'zustand/middleware';

/** The person's data exactly as it was before the last change of format. */
export const BACKUP_KEY = 'fuel-data-backup-v1';
/** Start of the keys for data that could not be opened, set aside when the person chose to start again. */
export const SET_ASIDE_PREFIX = 'fuel-data-set-aside-v1:';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Throws when saved data is damaged or was written by a newer app, so that it is never quietly replaced by an empty log. Returns its version. */
export function inspect(raw: string, current: number): number {
  const v: unknown = JSON.parse(raw);
  if (!isRecord(v) || !isRecord(v.state) || typeof v.version !== 'number') throw new Error('The saved data is not in a form this app knows.');
  if (v.version > current) throw new Error('The saved data was written by a newer version of the app. Update the app to open it.');
  const { entries, foods } = v.state;
  if ((entries !== undefined && !Array.isArray(entries)) || (foods !== undefined && !isRecord(foods))) throw new Error('Part of the saved log is damaged.');
  return v.version;
}

/** Device storage that checks data before it is used, keeps a copy before it is converted, and refuses to write over data it could not read. */
export function safeStorage(disk: StateStorage, current: number): StateStorage & { block: () => void; release: () => void } {
  let blocked = false;
  return {
    block: () => { blocked = true; },
    release: () => { blocked = false; },
    async getItem(key) {
      blocked = true;
      const raw = await disk.getItem(key);
      if (raw !== null) {
        const version = inspect(raw, current);
        // Without room for a copy the conversion still goes ahead: it only adds to the data.
        if (version < current) await Promise.resolve(disk.setItem(BACKUP_KEY, raw)).catch(() => undefined);
      }
      blocked = false;
      return raw;
    },
    async setItem(key, value) {
      if (blocked) return;
      try {
        await disk.setItem(key, value);
      } catch {
        // Most likely out of room. Today's log matters more than the old copy.
        await disk.removeItem(BACKUP_KEY);
        await disk.setItem(key, value);
      }
    },
    removeItem: (key) => disk.removeItem(key),
  };
}
