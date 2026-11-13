import { describe, expect, it } from 'vitest';
import { EMPTY_SYNC, type SyncData } from '../core/sync';
import type { Food } from '../core/types';
import { syncOnce, type BaseRecord, type SyncApi } from './engine';

const food = (id: string): Food => ({ id, source: 'custom', name: id, servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 100 } });
const data = (p: Partial<SyncData> = {}): SyncData => ({ ...EMPTY_SYNC, ...p });

class Server {
  version = 0;
  data: SyncData | null = null;
  beforePut: (() => void) | null = null;
  api: SyncApi = {
    get: async () => ({ version: this.version, data: this.data }),
    put: async (base, d) => {
      this.beforePut?.();
      this.beforePut = null;
      if (base !== this.version) return { ok: false };
      this.version++;
      this.data = d;
      return { ok: true, version: this.version };
    },
  };
}

class Device {
  local: SyncData;
  base: BaseRecord | null = null;
  constructor(public server: Server, initial: SyncData = EMPTY_SYNC) {
    this.local = initial;
  }
  sync() {
    return syncOnce({
      api: this.server.api,
      getLocal: () => this.local,
      applyLocal: (d) => { this.local = d; },
      loadBase: async () => this.base,
      saveBase: async (b) => { this.base = b; },
    });
  }
}

describe('syncOnce', () => {
  it('the first device uploads; a second device downloads', async () => {
    const s = new Server();
    const a = new Device(s, data({ foods: { x: food('x') }, favorites: ['x'] }));
    const b = new Device(s);
    expect(await a.sync()).toMatchObject({ status: 'synced', version: 1 });
    expect(await b.sync()).toMatchObject({ status: 'synced', changedLocal: true });
    expect(b.local.favorites).toEqual(['x']);
  });
  it('two devices that each added something end up with both', async () => {
    const s = new Server();
    const a = new Device(s);
    const b = new Device(s);
    await a.sync();
    await b.sync();
    a.local = data({ foods: { a: food('a') } });
    b.local = data({ foods: { b: food('b') } });
    await a.sync();
    await b.sync();
    await a.sync();
    expect(Object.keys(a.local.foods).sort()).toEqual(['a', 'b']);
    expect(Object.keys(b.local.foods).sort()).toEqual(['a', 'b']);
  });
  it('a deletion on one device reaches the other', async () => {
    const s = new Server();
    const a = new Device(s, data({ foods: { x: food('x') }, favorites: ['x'] }));
    const b = new Device(s);
    await a.sync();
    await b.sync();
    a.local = data({ foods: { x: food('x') }, favorites: [] });
    await a.sync();
    await b.sync();
    expect(b.local.favorites).toEqual([]);
  });
  it('retries when another device writes between the read and the write', async () => {
    const s = new Server();
    const a = new Device(s);
    const b = new Device(s);
    await a.sync();
    await b.sync();
    a.local = data({ foods: { a: food('a') } });
    b.local = data({ foods: { b: food('b') } });
    s.beforePut = () => { s.version++; s.data = data({ foods: { b: food('b') } }); };
    await a.sync();
    expect(Object.keys(s.data!.foods).sort()).toEqual(['a', 'b']);
    expect(Object.keys(a.local.foods).sort()).toEqual(['a', 'b']);
  });
  it('keeps an edit made on this device while the request was in flight', async () => {
    const s = new Server();
    const a = new Device(s, data({ foods: { a: food('a') } }));
    const b = new Device(s);
    await a.sync();
    await b.sync();
    b.local = data({ foods: { a: food('a'), b: food('b') } });
    await b.sync();
    // While a syncs, the person logs a new food on a.
    s.beforePut = undefined as never;
    const original = s.api.get;
    s.api.get = async () => { const r = await original(); a.local = data({ foods: { a: food('a'), c: food('c') } }); return r; };
    await a.sync();
    s.api.get = original;
    expect(Object.keys(a.local.foods).sort()).toEqual(['a', 'b', 'c']);
    await a.sync();
    expect(Object.keys(s.data!.foods).sort()).toEqual(['a', 'b', 'c']);
  });
  it('gives up with a clear error if the server keeps conflicting', async () => {
    const s = new Server();
    s.api.put = async () => ({ ok: false });
    await expect(new Device(s, data({ favorites: ['x'] })).sync()).rejects.toThrow(/another device/);
  });
});
