import { describe, expect, it } from 'vitest';
import { Accounts } from './accounts.js';
import { createHandler } from './app.js';
import { createFoodService } from './foods.js';
import { Reports } from './reports.js';

describe('Reports', () => {
  it('stores a reason and a short note, and nothing else about the sender', () => {
    const r = new Reports(':memory:');
    expect(r.add('usda:123', 'calories', '  Looks  way\ntoo high ', 5)).toBe(true);
    expect(r.list('usda:123')).toEqual([{ foodId: 'usda:123', reason: 'calories', note: 'Looks way too high', at: 5 }]);
  });
  it('refuses custom foods, unknown reasons and odd ids; trims long notes', () => {
    const r = new Reports(':memory:');
    expect(r.add('custom:abc', 'calories', '', 1)).toBe(false);
    expect(r.add('usda:1', 'spam', '', 1)).toBe(false);
    expect(r.add("usda:1'; DROP TABLE", 'other', '', 1)).toBe(false);
    expect(r.add(5, 'other', '', 1)).toBe(false);
    expect(r.add('off:3017620422003', 'other', 'x'.repeat(500), 1)).toBe(true);
    expect(r.list('off:3017620422003')[0]!.note).toHaveLength(200);
  });
  it('summarises the most reported foods first', () => {
    const r = new Reports(':memory:');
    r.add('usda:1', 'calories', '', 1);
    r.add('off:2', 'calories', '', 2);
    r.add('off:2', 'duplicate', '', 3);
    const s = r.summary();
    expect(s.map((x) => x.foodId)).toEqual(['off:2', 'usda:1']);
    expect(s[0]).toMatchObject({ count: 2, reasons: { calories: 1, duplicate: 1 }, lastAt: 3 });
  });
});

describe('report route', () => {
  const make = (withReports: boolean) => {
    const reports = new Reports(':memory:');
    const handler = createHandler({
      foods: createFoodService({ fetch: (async () => new Response('{}')) as typeof fetch }),
      accounts: new Accounts(':memory:'),
      mailer: { send: async () => {} },
      billing: null,
      ...(withReports ? { reports } : {}),
      appUrl: 'http://app.test',
      allowedOrigins: ['*'],
    });
    const post = async (body: unknown) => {
      const res = await handler(new Request('http://x/api/foods/report', { method: 'POST', body: JSON.stringify(body) }));
      return { status: res.status, body: await res.json() };
    };
    return { reports, post };
  };
  it('accepts a valid report and rejects a bad one', async () => {
    const { reports, post } = make(true);
    expect((await post({ foodId: 'usda:5', reason: 'nutrients', note: 'iron missing' })).status).toBe(200);
    expect(reports.list('usda:5')).toHaveLength(1);
    expect((await post({ foodId: 'custom:5', reason: 'nutrients' })).status).toBe(400);
  });
  it('is off without a report store, and rate limits one sender', async () => {
    expect((await make(false).post({ foodId: 'usda:5', reason: 'other' })).status).toBe(404);
    const { post } = make(true);
    for (let i = 0; i < 20; i++) await post({ foodId: 'usda:5', reason: 'other' });
    expect((await post({ foodId: 'usda:5', reason: 'other' })).status).toBe(429);
  });
});
