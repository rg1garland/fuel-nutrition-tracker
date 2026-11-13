import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Accounts } from './accounts.js';
import { createHandler } from './app.js';
import { createBilling } from './billing.js';
import { createFoodService } from './foods.js';
import type { Mailer } from './mailer.js';
import { POLICY_VERSION } from './policy.js';

const WH = 'whsec_test';
function setup(opts: { stripe?: (url: string, init?: RequestInit) => Response; t?: { now: number } } = {}) {
  const t = opts.t ?? { now: 1_800_000_000_000 };
  const sent: { to: string; subject: string; text: string }[] = [];
  const mailer: Mailer = { send: async (to, subject, text) => void sent.push({ to, subject, text }) };
  const stripeCalls: { url: string; init?: RequestInit }[] = [];
  const stripeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    stripeCalls.push({ url: String(input), init });
    return opts.stripe ? opts.stripe(String(input), init) : new Response('{}', { status: 200 });
  }) as typeof fetch;
  const accounts = new Accounts(':memory:', () => t.now);
  const billing = createBilling({ secretKey: 'sk_test', webhookSecret: WH, prices: { pro: 'price_pro', athlete: 'price_ath' }, appUrl: 'http://app.test' }, stripeFetch, () => t.now);
  const handler = createHandler({ foods: createFoodService({ fetch: (async () => new Response('{}')) as typeof fetch }), accounts, mailer, billing, appUrl: 'http://app.test', allowedOrigins: ['*'], now: () => t.now });
  const call = async (method: string, path: string, body?: unknown, token?: string, extra: Record<string, string> = {}) => {
    const res = await handler(new Request(`http://x${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const signup = async (email = 'ann@example.com') => (await call('POST', '/api/auth/register', { email, password: 'correct horse battery', ageConfirmed: true, policyVersion: POLICY_VERSION })).body as { token: string; user: { id: string }; plan: string };
  const webhook = (event: object, secret = WH, ts = Math.floor(t.now / 1000)) => {
    const raw = JSON.stringify(event);
    const sig = createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex');
    return call('POST', '/api/billing/stripe/webhook', raw, undefined, { 'stripe-signature': `t=${ts},v1=${sig}` });
  };
  return { call, signup, sent, stripeCalls, webhook, accounts, t };
}

describe('accounts over HTTP', () => {
  it('registers, reads the account, and refuses calls without a token', async () => {
    const s = setup();
    const me = await s.signup();
    expect(me.plan).toBe('free');
    const acct = await s.call('GET', '/api/account', undefined, me.token);
    expect(acct.body.user.email).toBe('ann@example.com');
    expect(acct.body.policyVersion).toBe(POLICY_VERSION);
    expect((await s.call('GET', '/api/account')).status).toBe(401);
    expect((await s.call('GET', '/api/sync', undefined, 'bad')).status).toBe(401);
  });
  it('maps errors to status codes without leaking detail', async () => {
    const s = setup();
    await s.signup();
    expect((await s.call('POST', '/api/auth/register', { email: 'ann@example.com', password: 'correct horse battery', ageConfirmed: true, policyVersion: POLICY_VERSION })).status).toBe(409);
    expect((await s.call('POST', '/api/auth/register', { email: 'b@example.com', password: 'correct horse battery', ageConfirmed: false, policyVersion: POLICY_VERSION })).status).toBe(400);
    expect((await s.call('POST', '/api/auth/login', { email: 'ann@example.com', password: 'nope nope nope' })).status).toBe(401);
    expect((await s.call('POST', '/api/auth/login', 'not json')).status).toBe(400);
  });
  it('rate-limits repeated attempts', async () => {
    const s = setup();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await s.call('POST', '/api/auth/login', { email: 'x@example.com', password: 'wrong wrong wrong' })).status;
    expect(last).toBe(429);
  });
});

describe('sync over HTTP', () => {
  it('saves, reads back, and answers a stale write with the newer copy', async () => {
    const s = setup();
    const { token } = await s.signup();
    expect((await s.call('GET', '/api/sync', undefined, token)).body).toEqual({ version: 0, data: null });
    expect((await s.call('PUT', '/api/sync', { baseVersion: 0, data: { entries: [1] } }, token)).body.version).toBe(1);
    const stale = await s.call('PUT', '/api/sync', { baseVersion: 0, data: { entries: [2] } }, token);
    expect(stale.status).toBe(409);
    expect(stale.body.data).toEqual({ entries: [1] });
    expect(stale.body.version).toBe(1);
  });
});

describe('consent and privacy rights', () => {
  it('records consent and exports everything the account holds', async () => {
    const s = setup();
    const { token } = await s.signup();
    await s.call('POST', '/api/consents', { kind: 'ai_report', granted: true, policyVersion: POLICY_VERSION }, token);
    expect((await s.call('GET', '/api/consents', undefined, token)).body.consents.ai_report).toBe(true);
    await s.call('PUT', '/api/sync', { baseVersion: 0, data: { hello: 'world' } }, token);
    const ex = (await s.call('GET', '/api/account/export', undefined, token)).body;
    expect(ex.snapshot.data).toEqual({ hello: 'world' });
    expect(ex.consents.length).toBe(1);
    expect(ex.user.email).toBe('ann@example.com');
  });
  it('deletes the account only with the right password', async () => {
    const s = setup();
    const { token } = await s.signup();
    expect((await s.call('DELETE', '/api/account', { password: 'wrong' }, token)).status).toBe(401);
    expect((await s.call('DELETE', '/api/account', { password: 'correct horse battery' }, token)).status).toBe(200);
    expect((await s.call('GET', '/api/account', undefined, token)).status).toBe(401);
  });
});

describe('password reset over HTTP', () => {
  it('emails a link for a real account, says the same for a fake one, and resets', async () => {
    const s = setup();
    const { token } = await s.signup();
    const fake = await s.call('POST', '/api/auth/forgot', { email: 'ghost@example.com' });
    const real = await s.call('POST', '/api/auth/forgot', { email: 'ann@example.com' });
    expect(fake).toEqual(real);
    await Promise.resolve();
    expect(s.sent.length).toBe(1);
    const link = /token=([^\s]+)/.exec(s.sent[0].text)![1];
    expect(s.sent[0].text).toContain('http://app.test/reset?token=');
    expect((await s.call('POST', '/api/auth/reset', { token: decodeURIComponent(link), password: 'a brand new password' })).status).toBe(200);
    expect((await s.call('GET', '/api/account', undefined, token)).status).toBe(401);
    expect((await s.call('POST', '/api/auth/login', { email: 'ann@example.com', password: 'a brand new password' })).status).toBe(200);
  });
});

describe('billing', () => {
  const sub = (userId: string, price: string, status = 'active', created = 1_800_000_000, id = 'evt_a', type = 'customer.subscription.updated') => ({
    id, type, created,
    data: { object: { customer: 'cus_1', status, metadata: { user_id: userId }, items: { data: [{ price: { id: price }, current_period_end: created + 30 * 86400 }] } } },
  });
  it('rejects bad, missing and stale signatures', async () => {
    const s = setup();
    const { user } = await s.signup();
    const ev = sub(user.id, 'price_pro');
    expect((await s.webhook(ev, 'wrong_secret')).status).toBe(400);
    expect((await s.webhook(ev, WH, Math.floor(s.t.now / 1000) - 3600)).status).toBe(400);
    expect((await s.call('POST', '/api/billing/stripe/webhook', JSON.stringify(ev))).status).toBe(400);
  });
  it('turns on Pro from a signed event, ignores repeats, and ignores older events', async () => {
    const s = setup();
    const { user, token } = await s.signup();
    expect((await s.webhook(sub(user.id, 'price_pro'))).body.result).toBe('applied');
    expect((await s.call('GET', '/api/account', undefined, token)).body.plan).toBe('pro');
    expect((await s.webhook(sub(user.id, 'price_pro'))).body.result).toBe('duplicate');
    await s.webhook(sub(user.id, 'price_ath', 'active', 1_800_000_100, 'evt_b'));
    expect((await s.call('GET', '/api/account', undefined, token)).body.plan).toBe('athlete');
    await s.webhook(sub(user.id, 'price_pro', 'active', 1_799_999_000, 'evt_c')); // older than the last applied
    expect((await s.call('GET', '/api/account', undefined, token)).body.plan).toBe('athlete');
    await s.webhook(sub(user.id, 'price_ath', 'canceled', 1_800_000_200, 'evt_d', 'customer.subscription.deleted'));
    expect((await s.call('GET', '/api/account', undefined, token)).body.plan).toBe('free');
  });
  it('ignores prices it does not know', async () => {
    const s = setup();
    const { user } = await s.signup();
    expect((await s.webhook(sub(user.id, 'price_other'))).body.result).toBe('ignored');
  });
  it('creates a checkout session with the user id attached', async () => {
    const s = setup({ stripe: () => new Response(JSON.stringify({ url: 'https://checkout.stripe.test/s1' }), { status: 200 }) });
    const { token, user } = await s.signup();
    const r = await s.call('POST', '/api/billing/checkout', { plan: 'pro' }, token);
    expect(r.body.url).toBe('https://checkout.stripe.test/s1');
    const sent = new URLSearchParams(String(s.stripeCalls[0].init?.body));
    expect(sent.get('client_reference_id')).toBe(user.id);
    expect(sent.get('line_items[0][price]')).toBe('price_pro');
    expect((await s.call('POST', '/api/billing/checkout', { plan: 'free' }, token)).status).toBe(400);
    expect((await s.call('POST', '/api/billing/portal', {}, token)).status).toBe(404);
  });
  it('cancels the subscription before deleting the account, and keeps the account if Stripe fails', async () => {
    let fail = true;
    const s = setup({
      stripe: (url, init) => {
        if (url.includes('/subscriptions?customer')) return new Response(JSON.stringify({ data: [{ id: 'sub_1', status: 'active' }] }), { status: 200 });
        if (init?.method === 'DELETE') return fail ? new Response('{}', { status: 500 }) : new Response('{}', { status: 200 });
        return new Response('{}', { status: 200 });
      },
    });
    const { user, token } = await s.signup();
    await s.webhook(sub(user.id, 'price_pro'));
    expect((await s.call('DELETE', '/api/account', { password: 'correct horse battery' }, token)).status).toBe(500);
    expect((await s.call('GET', '/api/account', undefined, token)).status).toBe(200);
    fail = false;
    expect((await s.call('DELETE', '/api/account', { password: 'correct horse battery' }, token)).status).toBe(200);
    expect(s.stripeCalls.some((c) => c.url.endsWith('/subscriptions/sub_1') && c.init?.method === 'DELETE')).toBe(true);
  });
});
