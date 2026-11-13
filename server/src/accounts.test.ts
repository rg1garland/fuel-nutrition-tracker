import { describe, expect, it } from 'vitest';
import { Accounts, AccountError } from './accounts.js';
import { POLICY_VERSION } from './policy.js';

const reg = (a: Accounts, email = 'Ann@Example.com', password = 'correct horse battery') => a.register({ email, password, ageConfirmed: true, policyVersion: POLICY_VERSION });
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof AccountError ? e.code : 'other';
  }
  return 'none';
};

describe('sign-up and sign-in', () => {
  it('registers, lowercases the email, and signs in', () => {
    const a = new Accounts(':memory:');
    const { user, token } = reg(a);
    expect(user.email).toBe('ann@example.com');
    expect(a.authenticate(token)?.id).toBe(user.id);
    expect(a.login(' ANN@example.com ', 'correct horse battery').user.id).toBe(user.id);
  });
  it('rejects bad input with the right codes', () => {
    const a = new Accounts(':memory:');
    expect(code(() => reg(a, 'nope'))).toBe('invalid');
    expect(code(() => reg(a, 'a@b.co', 'short'))).toBe('invalid');
    expect(code(() => a.register({ email: 'a@b.co', password: 'long enough pw', ageConfirmed: false, policyVersion: POLICY_VERSION }))).toBe('invalid');
    expect(code(() => a.register({ email: 'a@b.co', password: 'long enough pw', ageConfirmed: true, policyVersion: 'old' }))).toBe('invalid');
    reg(a);
    expect(code(() => reg(a))).toBe('exists');
  });
  it('gives one answer for a wrong password and an unknown email', () => {
    const a = new Accounts(':memory:');
    reg(a);
    expect(code(() => a.login('ann@example.com', 'wrong password!!'))).toBe('credentials');
    expect(code(() => a.login('nobody@example.com', 'wrong password!!'))).toBe('credentials');
  });
  it('expires sessions after 30 days and supports logout', () => {
    let t = 1_000_000;
    const a = new Accounts(':memory:', () => t);
    const { token } = reg(a);
    const second = a.login('ann@example.com', 'correct horse battery').token;
    a.logout(second);
    expect(a.authenticate(second)).toBeNull();
    t += 31 * 86400_000;
    expect(a.authenticate(token)).toBeNull();
    expect(a.authenticate(null)).toBeNull();
  });
});

describe('sync snapshots', () => {
  it('uses compare-and-set versions', () => {
    const a = new Accounts(':memory:');
    const { user } = reg(a);
    expect(a.getSnapshot(user.id)).toBeNull();
    expect(a.putSnapshot(user.id, 0, '{"a":1}').version).toBe(1);
    expect(code(() => a.putSnapshot(user.id, 0, '{"a":2}'))).toBe('conflict');
    expect(a.putSnapshot(user.id, 1, '{"a":2}').version).toBe(2);
    expect(JSON.parse(a.getSnapshot(user.id)!.data)).toEqual({ a: 2 });
  });
  it('refuses invalid JSON and oversize data', () => {
    const a = new Accounts(':memory:');
    const { user } = reg(a);
    expect(code(() => a.putSnapshot(user.id, 0, 'not json'))).toBe('invalid');
    expect(code(() => a.putSnapshot(user.id, 0, '"' + 'x'.repeat(5_000_001) + '"'))).toBe('too_large');
  });
  it('keeps each account\'s data separate', () => {
    const a = new Accounts(':memory:');
    const one = reg(a).user;
    const two = reg(a, 'bo@example.com').user;
    a.putSnapshot(one.id, 0, '{"mine":1}');
    expect(a.getSnapshot(two.id)).toBeNull();
  });
});

describe('consent', () => {
  it('records an append-only history and uses the latest choice for the current policy', () => {
    const a = new Accounts(':memory:');
    const { user } = reg(a);
    expect(a.currentConsents(user.id).ai_report).toBe(false);
    a.recordConsent(user.id, 'ai_report', true, POLICY_VERSION);
    expect(a.currentConsents(user.id).ai_report).toBe(true);
    a.recordConsent(user.id, 'ai_report', false, POLICY_VERSION);
    expect(a.currentConsents(user.id).ai_report).toBe(false);
    expect(a.consentHistory(user.id).length).toBe(2);
    expect(code(() => a.recordConsent(user.id, 'something', true, POLICY_VERSION))).toBe('invalid');
    expect(code(() => a.recordConsent(user.id, 'ai_report', true, 'old'))).toBe('invalid');
  });
});

describe('subscriptions', () => {
  it('gives the paid plan while active, with a 3-day grace after the period ends, then Free', () => {
    let t = 10_000_000_000;
    const a = new Accounts(':memory:', () => t);
    const { user } = reg(a);
    expect(a.plan(user.id)).toBe('free');
    a.setSubscription(user.id, { plan: 'pro', status: 'active', periodEnd: t + 86400_000, customerId: 'cus_1' }, 1);
    expect(a.plan(user.id)).toBe('pro');
    t += 3 * 86400_000;
    expect(a.plan(user.id)).toBe('pro');
    t += 2 * 86400_000;
    expect(a.plan(user.id)).toBe('free');
  });
  it('ignores older events and repeated event ids', () => {
    const a = new Accounts(':memory:');
    const { user } = reg(a);
    expect(a.setSubscription(user.id, { plan: 'athlete', status: 'active', periodEnd: null, customerId: 'cus_9' }, 100)).toBe(true);
    expect(a.setSubscription(user.id, { plan: 'free', status: 'canceled', periodEnd: null, customerId: null }, 50)).toBe(false);
    expect(a.plan(user.id)).toBe('athlete');
    expect(a.userIdForCustomer('cus_9')).toBe(user.id);
    expect(a.claimBillingEvent('evt_1')).toBe(true);
    expect(a.claimBillingEvent('evt_1')).toBe(false);
  });
});

describe('password reset', () => {
  it('works once, signs everyone out, and expires after an hour', () => {
    let t = 1_000_000;
    const a = new Accounts(':memory:', () => t);
    const { user, token } = reg(a);
    const r = a.requestReset('ANN@example.com')!;
    a.resetPassword(r.token, 'a brand new password');
    expect(a.authenticate(token)).toBeNull();
    expect(a.login('ann@example.com', 'a brand new password').user.id).toBe(user.id);
    expect(code(() => a.login('ann@example.com', 'correct horse battery'))).toBe('credentials');
    expect(code(() => a.resetPassword(r.token, 'another new password'))).toBe('invalid');
    t += 61_000;
    const r2 = a.requestReset('ann@example.com')!;
    t += 3601_000;
    expect(code(() => a.resetPassword(r2.token, 'another new password'))).toBe('invalid');
  });
  it('says nothing about unknown emails and limits requests to one a minute', () => {
    let t = 1_000_000;
    const a = new Accounts(':memory:', () => t);
    reg(a);
    expect(a.requestReset('ghost@example.com')).toBeNull();
    expect(a.requestReset('ann@example.com')).not.toBeNull();
    expect(a.requestReset('ann@example.com')).toBeNull();
    t += 61_000;
    expect(a.requestReset('ann@example.com')).not.toBeNull();
  });
  it('a new request cancels the earlier link', () => {
    let t = 1_000_000;
    const a = new Accounts(':memory:', () => t);
    reg(a);
    const first = a.requestReset('ann@example.com')!;
    t += 61_000;
    a.requestReset('ann@example.com');
    expect(code(() => a.resetPassword(first.token, 'a brand new password'))).toBe('invalid');
  });
});

describe('account deletion and export', () => {
  it('needs the password, runs the cleanup first, and removes everything', async () => {
    const a = new Accounts(':memory:');
    const { user, token } = reg(a);
    a.putSnapshot(user.id, 0, '{"x":1}');
    a.recordConsent(user.id, 'ai_report', true, POLICY_VERSION);
    expect(a.exportAll(user.id).snapshot?.data).toEqual({ x: 1 });
    await expect(a.deleteAccount(user.id, 'wrong password!!')).rejects.toThrow();
    let cleaned = false;
    await expect(a.deleteAccount(user.id, 'correct horse battery', async () => { throw new Error('stripe down'); })).rejects.toThrow('stripe down');
    expect(a.authenticate(token)).not.toBeNull();
    await a.deleteAccount(user.id, 'correct horse battery', async () => { cleaned = true; });
    expect(cleaned).toBe(true);
    expect(a.authenticate(token)).toBeNull();
    expect(a.getSnapshot(user.id)).toBeNull();
    expect(a.consentHistory(user.id)).toEqual([]);
    expect(code(() => a.login('ann@example.com', 'correct horse battery'))).toBe('credentials');
  });
});
