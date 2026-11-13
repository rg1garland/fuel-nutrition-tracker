import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CONSENT_KINDS, MIN_AGE, POLICY_VERSION, type ConsentKind } from './policy.js';
import { entitledPlan, type Plan, type SubscriptionRow } from './plans.js';

export class AccountError extends Error {
  constructor(public code: 'invalid' | 'exists' | 'credentials' | 'unauthorized' | 'conflict' | 'too_large' | 'cooldown', message: string) {
    super(message);
  }
}

export interface User {
  id: string;
  email: string;
}

const SESSION_MS = 30 * 86400_000;
const RESET_MS = 3600_000;
const RESET_COOLDOWN_MS = 60_000;
export const MAX_SNAPSHOT_BYTES = 5_000_000;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const hashPassword = (pw: string, salt: Buffer) => scryptSync(pw.normalize('NFKC'), salt, 64);
const newToken = () => randomBytes(32).toString('base64url');

export class Accounts {
  private db: DatabaseSync;

  constructor(path: string, private now: () => number = Date.now) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS snapshots (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, version INTEGER NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS consents (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, granted INTEGER NOT NULL, policy_version TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS subscriptions (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, plan TEXT NOT NULL, status TEXT NOT NULL, customer_id TEXT, period_end INTEGER, event_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS billing_events (id TEXT PRIMARY KEY, processed_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
    `);
  }

  close() {
    this.db.close();
  }

  // ---- sign-up and sign-in -------------------------------------------------------------------------------------

  register(input: { email: string; password: string; ageConfirmed: boolean; policyVersion: string }): { user: User; token: string } {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL.test(email)) throw new AccountError('invalid', 'Enter a valid email address.');
    if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 200) throw new AccountError('invalid', 'Use a password of 10 to 200 characters.');
    if (input.ageConfirmed !== true) throw new AccountError('invalid', `You must be ${MIN_AGE} or older to create an account.`);
    if (input.policyVersion !== POLICY_VERSION) throw new AccountError('invalid', 'The privacy policy has changed. Reload the app and review it before signing up.');
    if (this.db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new AccountError('exists', 'An account with that email already exists. Try signing in.');
    const id = randomBytes(12).toString('hex');
    const salt = randomBytes(16);
    this.db.prepare('INSERT INTO users (id, email, salt, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, email, salt, hashPassword(input.password, salt), this.now());
    return { user: { id, email }, token: this.startSession(id) };
  }

  login(emailRaw: string, password: string): { user: User; token: string } {
    const email = String(emailRaw).trim().toLowerCase();
    const row = this.db.prepare('SELECT id, salt, hash FROM users WHERE email = ?').get(email) as { id: string; salt: Uint8Array; hash: Uint8Array } | undefined;
    // Always do the same work, so a missing account takes as long as a wrong password.
    const salt = row ? Buffer.from(row.salt) : Buffer.alloc(16);
    const candidate = hashPassword(String(password).slice(0, 200), salt);
    const ok = row ? timingSafeEqual(candidate, Buffer.from(row.hash)) : false;
    if (!row || !ok) throw new AccountError('credentials', 'Email or password is not right.');
    return { user: { id: row.id, email }, token: this.startSession(row.id) };
  }

  private startSession(userId: string): string {
    const token = newToken();
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), userId, this.now() + SESSION_MS);
    return token;
  }

  authenticate(token: string | null | undefined): User | null {
    if (!token) return null;
    const row = this.db
      .prepare('SELECT u.id AS id, u.email AS email, s.expires_at AS exp FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?')
      .get(sha(token)) as { id: string; email: string; exp: number } | undefined;
    if (!row) return null;
    if (row.exp <= this.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
      return null;
    }
    return { id: row.id, email: row.email };
  }

  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  }

  /** Deletes the account and everything stored for it. `beforeDelete` runs first (for example to cancel billing); if it throws, nothing is deleted. */
  async deleteAccount(userId: string, password: string, beforeDelete?: () => Promise<void>): Promise<void> {
    const row = this.db.prepare('SELECT email, salt, hash FROM users WHERE id = ?').get(userId) as { email: string; salt: Uint8Array; hash: Uint8Array } | undefined;
    if (!row || !timingSafeEqual(hashPassword(String(password).slice(0, 200), Buffer.from(row.salt)), Buffer.from(row.hash))) {
      throw new AccountError('credentials', 'Password is not right.');
    }
    if (beforeDelete) await beforeDelete();
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }

  // ---- sync snapshots ------------------------------------------------------------------------------------------

  getSnapshot(userId: string): { version: number; data: string; updatedAt: number } | null {
    const r = this.db.prepare('SELECT version, data, updated_at AS updatedAt FROM snapshots WHERE user_id = ?').get(userId) as { version: number; data: string; updatedAt: number } | undefined;
    return r ?? null;
  }

  /** Compare-and-set: only succeeds when `expectedVersion` is still the stored version (0 for none). */
  putSnapshot(userId: string, expectedVersion: number, data: string): { version: number } {
    if (typeof data !== 'string' || Buffer.byteLength(data) > MAX_SNAPSHOT_BYTES) throw new AccountError('too_large', 'That is more data than one account can sync.');
    try {
      JSON.parse(data);
    } catch {
      throw new AccountError('invalid', 'Sync data must be valid JSON.');
    }
    const cur = this.getSnapshot(userId);
    const curVersion = cur?.version ?? 0;
    if (curVersion !== expectedVersion) throw new AccountError('conflict', 'Another device saved first.');
    const version = curVersion + 1;
    this.db
      .prepare('INSERT INTO snapshots (user_id, version, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at')
      .run(userId, version, data, this.now());
    return { version };
  }

  // ---- consent (append-only) -----------------------------------------------------------------------------------

  recordConsent(userId: string, kind: string, granted: boolean, policyVersion: string) {
    if (!(CONSENT_KINDS as readonly string[]).includes(kind)) throw new AccountError('invalid', 'Unknown consent type.');
    if (policyVersion !== POLICY_VERSION) throw new AccountError('invalid', 'The privacy policy has changed. Reload the app.');
    this.db.prepare('INSERT INTO consents (user_id, kind, granted, policy_version, at) VALUES (?, ?, ?, ?, ?)').run(userId, kind, granted ? 1 : 0, policyVersion, this.now());
  }

  /** The latest choice for each consent type. A grant given under an older policy version no longer counts. */
  currentConsents(userId: string): Record<ConsentKind, boolean> {
    const out = Object.fromEntries(CONSENT_KINDS.map((k) => [k, false])) as Record<ConsentKind, boolean>;
    for (const kind of CONSENT_KINDS) {
      const r = this.db.prepare('SELECT granted, policy_version AS pv FROM consents WHERE user_id = ? AND kind = ? ORDER BY id DESC LIMIT 1').get(userId, kind) as { granted: number; pv: string } | undefined;
      out[kind] = !!r && r.granted === 1 && r.pv === POLICY_VERSION;
    }
    return out;
  }

  consentHistory(userId: string) {
    return this.db.prepare('SELECT kind, granted, policy_version AS policyVersion, at FROM consents WHERE user_id = ? ORDER BY id').all(userId);
  }

  // ---- subscription --------------------------------------------------------------------------------------------

  getSubscription(userId: string): (SubscriptionRow & { customerId: string | null; eventAt: number }) | null {
    const r = this.db.prepare('SELECT plan, status, period_end AS periodEnd, customer_id AS customerId, event_at AS eventAt FROM subscriptions WHERE user_id = ?').get(userId) as
      | { plan: Plan; status: string; periodEnd: number | null; customerId: string | null; eventAt: number }
      | undefined;
    return r ?? null;
  }

  plan(userId: string): Plan {
    return entitledPlan(this.getSubscription(userId), this.now());
  }

  /** Records a billing change. Ignores events older than the one already applied, so out-of-order delivery cannot downgrade a person. */
  setSubscription(userId: string, s: { plan: Plan; status: string; periodEnd: number | null; customerId: string | null }, eventAt: number): boolean {
    const cur = this.getSubscription(userId);
    if (cur && cur.eventAt > eventAt) return false;
    this.db
      .prepare(
        'INSERT INTO subscriptions (user_id, plan, status, customer_id, period_end, event_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = excluded.status, customer_id = COALESCE(excluded.customer_id, subscriptions.customer_id), period_end = excluded.period_end, event_at = excluded.event_at, updated_at = excluded.updated_at',
      )
      .run(userId, s.plan, s.status, s.customerId, s.periodEnd, eventAt, this.now());
    return true;
  }

  userIdForCustomer(customerId: string): string | null {
    const r = this.db.prepare('SELECT user_id AS id FROM subscriptions WHERE customer_id = ?').get(customerId) as { id: string } | undefined;
    return r?.id ?? null;
  }

  /** True the first time an event id is seen, false for repeats. */
  claimBillingEvent(id: string): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO billing_events (id, processed_at) VALUES (?, ?)').run(id, this.now()).changes === 1;
  }

  // ---- password reset ------------------------------------------------------------------------------------------

  /** Returns a one-time token to email, or null when there is no such account or one was sent under a minute ago. Callers must answer the same either way. */
  requestReset(emailRaw: string): { token: string; email: string } | null {
    const email = String(emailRaw).trim().toLowerCase();
    const u = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (!u) return null;
    const recent = this.db.prepare('SELECT 1 FROM password_resets WHERE user_id = ? AND created_at > ?').get(u.id, this.now() - RESET_COOLDOWN_MS);
    if (recent) return null;
    this.db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(u.id);
    const token = newToken();
    this.db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(sha(token), u.id, this.now() + RESET_MS, this.now());
    return { token, email };
  }

  resetPassword(token: string, newPassword: string) {
    if (typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 200) throw new AccountError('invalid', 'Use a password of 10 to 200 characters.');
    const r = this.db.prepare('SELECT user_id AS id, expires_at AS exp FROM password_resets WHERE token_hash = ?').get(sha(String(token))) as { id: string; exp: number } | undefined;
    if (!r || r.exp <= this.now()) throw new AccountError('invalid', 'This reset link is invalid or has expired. Request a new one.');
    const salt = randomBytes(16);
    this.db.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').run(salt, hashPassword(newPassword, salt), r.id);
    this.db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(r.id);
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(r.id); // everyone signed in with the old password is signed out
  }

  /** Account data for the person's own download. */
  exportAll(userId: string) {
    const user = this.db.prepare('SELECT id, email, created_at AS createdAt FROM users WHERE id = ?').get(userId);
    const snap = this.getSnapshot(userId);
    return { user, snapshot: snap ? { version: snap.version, updatedAt: snap.updatedAt, data: JSON.parse(snap.data) } : null, consents: this.consentHistory(userId), subscription: this.getSubscription(userId) };
  }
}
