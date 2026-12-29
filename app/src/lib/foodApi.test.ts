import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkConnection } from './foodApi';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: null } }));

const fetchMock = vi.fn<typeof fetch>();
const fuelHealth = (usda: string, openFoodFacts: string) => ({
  ok: true,
  service: 'fuel',
  databases: { usda, openFoodFacts },
});

describe('checkConnection', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reports an unreachable server separately', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(checkConnection()).resolves.toMatchObject({
      ok: false,
      issue: 'server-unreachable',
      message: expect.stringContaining('Server unreachable'),
    });
  });

  it('identifies a server without Fuel health details', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'not found' }), { status: 404 }));
    await expect(checkConnection()).resolves.toMatchObject({
      ok: false,
      issue: 'wrong-server',
      message: expect.stringContaining('Wrong server'),
    });

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await expect(checkConnection()).resolves.toMatchObject({ ok: false, issue: 'wrong-server' });
  });

  it('returns independent USDA and Open Food Facts health results', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(fuelHealth('missing_key', 'failing')), { status: 200 }));
    await expect(checkConnection()).resolves.toEqual({
      ok: true,
      usda: 'missing_key',
      openFoodFacts: 'failing',
    });
  });
});
