import { EMPTY_SYNC, deepEqual, mergeSync, normalizeSync, type SyncData } from '../core/sync';

export interface SyncApi {
  get(): Promise<{ version: number; data: unknown }>;
  put(baseVersion: number, data: SyncData): Promise<{ ok: true; version: number } | { ok: false }>;
}

export interface BaseRecord {
  version: number;
  data: SyncData;
}

export interface SyncDeps {
  api: SyncApi;
  /** Current device data. Called again after the network round trips to notice edits made meanwhile. */
  getLocal: () => SyncData;
  applyLocal: (data: SyncData) => void;
  /** What this device and the server last agreed on. */
  loadBase: () => Promise<BaseRecord | null>;
  saveBase: (b: BaseRecord) => Promise<void>;
}

export type SyncResult = { status: 'synced'; version: number; changedLocal: boolean } | { status: 'busy' };

const MAX_ATTEMPTS = 4;
const CONFLICT = 'Could not finish syncing because another device kept changing the data. Try again.';

/**
 * Pull, merge three ways, push. A conflicting write by another device is retried from the top.
 * Edits made on this device while the request was in flight are merged in rather than overwritten, and sent next time.
 */
export async function syncOnce(deps: SyncDeps): Promise<SyncResult> {
  let changedLocal = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const base = await deps.loadBase();
    const local = deps.getLocal();
    const remote = await deps.api.get();
    const remoteData = remote.data == null ? null : normalizeSync(remote.data);
    const merged = remoteData ? mergeSync(local, remoteData, base ? normalizeSync(base.data) : EMPTY_SYNC) : local;

    let version = remote.version;
    if (!remoteData || !deepEqual(merged, remoteData)) {
      const res = await deps.api.put(remote.version, merged);
      if (!res.ok) continue; // someone else wrote first: start over with their copy
      version = res.version;
    }

    const now = deps.getLocal();
    if (deepEqual(now, local)) {
      if (!deepEqual(local, merged)) {
        deps.applyLocal(merged);
        changedLocal = true;
      }
    } else {
      const both = mergeSync(now, merged, local);
      deps.applyLocal(both);
      changedLocal = true;
    }
    await deps.saveBase({ version, data: merged });
    return { status: 'synced', version, changedLocal };
  }
  throw new Error(CONFLICT);
}

/** Replaces the account's copy with nothing, on purpose. Other devices then drop what they had synced. Throws, changing nothing here, when the server cannot be reached. */
export async function wipeRemote(api: SyncApi): Promise<BaseRecord> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const remote = await api.get();
    const res = await api.put(remote.version, EMPTY_SYNC);
    if (res.ok) return { version: res.version, data: EMPTY_SYNC };
  }
  throw new Error(CONFLICT);
}
