import { AccountError, Accounts } from './accounts.js';
import { applyStripeEvent, type Billing } from './billing.js';
import { UpstreamError, type FoodService } from './foods.js';
import type { Mailer } from './mailer.js';
import { Reports } from './reports.js';
import { POLICY_VERSION } from './policy.js';
import { createRateLimiter } from './ratelimit.js';

export interface AppDeps {
  foods: FoodService;
  accounts: Accounts;
  mailer: Mailer;
  billing: Billing | null;
  /** Public address of the web app, used in emailed links. */
  appUrl: string;
  /** Origins allowed to call the API from a browser. Use ['*'] only in development. */
  allowedOrigins: string[];
  /** Optional: where "Report a problem" reports are kept. Without it the endpoint is off. */
  reports?: Reports;
  now?: () => number;
}

const STATUS: Record<AccountError['code'], number> = { invalid: 400, exists: 409, credentials: 401, unauthorized: 401, conflict: 409, too_large: 413, cooldown: 429 };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

async function readJson(req: Request, limit: number): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > limit) throw new AccountError('too_large', 'That request is too large.');
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  throw new AccountError('invalid', 'Send a JSON object.');
}

/** A web-standard request handler, so tests can call it without opening a port. */
export function createHandler(deps: AppDeps) {
  const { accounts } = deps;
  const authLimit = createRateLimiter(10, 15 * 60_000, deps.now);
  const reportLimit = createRateLimiter(20, 60 * 60_000, deps.now);
  const bearer = (req: Request) => /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? null;
  const ipOf = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin');
    const cors: Record<string, string> = {};
    if (origin && (deps.allowedOrigins.includes('*') || deps.allowedOrigins.includes(origin))) {
      cors['Access-Control-Allow-Origin'] = deps.allowedOrigins.includes('*') ? '*' : origin;
      cors['Vary'] = 'Origin';
      cors['Access-Control-Allow-Methods'] = 'GET,POST,PUT,DELETE,OPTIONS';
      cors['Access-Control-Allow-Headers'] = 'Content-Type,Authorization';
    }
    const reply = (body: unknown, status = 200) => json(body, status, cors);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    const path = url.pathname;
    const m = req.method;
    try {
      if (m === 'GET' && path === '/health') {
        return reply({ ok: true, service: 'fuel', usda: deps.foods.usdaEnabled, databases: await deps.foods.health() });
      }

      // ---- foods (no account needed)
      if (m === 'GET' && path === '/api/foods/search') {
        const q = (url.searchParams.get('q') ?? '').trim();
        if (q.length < 2 || q.length > 100) return reply({ error: 'Type at least 2 characters.' }, 400);
        if (url.searchParams.get('quick') === '1') return reply({ foods: deps.foods.suggest(q), partial: false });
        return reply(await deps.foods.search(q));
      }
      if (m === 'POST' && path === '/api/foods/report') {
        if (!deps.reports) return reply({ error: 'Reports are not set up.' }, 404);
        if (!reportLimit.allow(ipOf(req))) return reply({ error: 'Too many reports. Try again later.' }, 429);
        const b = await readJson(req, 2_000);
        const ok = deps.reports.add(b.foodId, b.reason, b.note, (deps.now ?? Date.now)());
        return ok ? reply({ ok: true }) : reply({ error: 'That report was not valid.' }, 400);
      }
      const pt = /^\/api\/foods\/usda\/(\d{1,9})\/portions$/.exec(path);
      if (m === 'GET' && pt) return reply({ servings: await deps.foods.portions(pt[1]) });
      const bc = /^\/api\/foods\/barcode\/(\d+)$/.exec(path);
      if (m === 'GET' && bc) {
        if (bc[1].length < 8 || bc[1].length > 14) return reply({ error: 'Barcodes have 8 to 14 digits.' }, 400);
        const food = await deps.foods.barcode(bc[1]);
        return food ? reply({ food }) : reply({ error: 'No product found for that barcode.' }, 404);
      }

      // ---- billing webhook (signed by Stripe, not by a person)
      if (m === 'POST' && path === '/api/billing/stripe/webhook') {
        if (!deps.billing) return reply({ error: 'Billing is not set up.' }, 404);
        const raw = await req.text();
        const event = deps.billing.verifyWebhook(raw, req.headers.get('stripe-signature'));
        if (!event) return reply({ error: 'Bad signature.' }, 400);
        return reply({ received: true, result: applyStripeEvent(accounts, deps.billing, event) });
      }

      // ---- sign-up and sign-in
      if (m === 'POST' && path.startsWith('/api/auth/')) {
        const body = await readJson(req, 20_000);
        const step = path.slice('/api/auth/'.length);
        if (step === 'logout') {
          const t = bearer(req);
          if (t) accounts.logout(t);
          return reply({ ok: true });
        }
        if (!['register', 'login', 'forgot', 'reset'].includes(step)) return reply({ error: 'Not found.' }, 404);
        if (!authLimit.allow(`${ipOf(req)}`) || (typeof body.email === 'string' && !authLimit.allow(`e:${body.email.toLowerCase()}`))) {
          return reply({ error: 'Too many attempts. Wait a few minutes and try again.' }, 429);
        }
        if (step === 'register') {
          const r = accounts.register({ email: String(body.email ?? ''), password: String(body.password ?? ''), ageConfirmed: body.ageConfirmed === true, policyVersion: String(body.policyVersion ?? '') });
          return reply({ token: r.token, user: r.user, plan: accounts.plan(r.user.id) }, 201);
        }
        if (step === 'login') {
          const r = accounts.login(String(body.email ?? ''), String(body.password ?? ''));
          return reply({ token: r.token, user: r.user, plan: accounts.plan(r.user.id) });
        }
        if (step === 'forgot') {
          const found = accounts.requestReset(String(body.email ?? ''));
          if (found) {
            const link = `${deps.appUrl}/reset?token=${encodeURIComponent(found.token)}`;
            void deps.mailer.send(found.email, 'Reset your Fuel password', `Use this link within one hour to choose a new password:\n\n${link}\n\nIf you did not ask for this, you can ignore this email. Your password will not change.`).catch(() => undefined);
          }
          // The same answer whether or not the account exists.
          return reply({ ok: true });
        }
        accounts.resetPassword(String(body.token ?? ''), String(body.password ?? ''));
        return reply({ ok: true });
      }

      // ---- everything below needs a signed-in person
      if (path.startsWith('/api/account') || path === '/api/consents' || path === '/api/sync' || path.startsWith('/api/billing/')) {
        const user = accounts.authenticate(bearer(req));
        if (!user) return reply({ error: 'Sign in to continue.' }, 401);

        if (m === 'GET' && path === '/api/account') {
          return reply({ user, plan: accounts.plan(user.id), consents: accounts.currentConsents(user.id), policyVersion: POLICY_VERSION });
        }
        if (m === 'GET' && path === '/api/account/export') return reply(accounts.exportAll(user.id));
        if (m === 'DELETE' && path === '/api/account') {
          const body = await readJson(req, 2000);
          const sub = accounts.getSubscription(user.id);
          await accounts.deleteAccount(user.id, String(body.password ?? ''), async () => {
            if (sub?.customerId && deps.billing) await deps.billing.cancelAll(sub.customerId);
          });
          return reply({ ok: true });
        }
        if (path === '/api/consents') {
          if (m === 'GET') return reply({ consents: accounts.currentConsents(user.id), policyVersion: POLICY_VERSION });
          if (m === 'POST') {
            const body = await readJson(req, 2000);
            accounts.recordConsent(user.id, String(body.kind ?? ''), body.granted === true, String(body.policyVersion ?? ''));
            return reply({ consents: accounts.currentConsents(user.id) });
          }
        }
        if (path === '/api/sync') {
          if (m === 'GET') {
            const s = accounts.getSnapshot(user.id);
            return reply({ version: s?.version ?? 0, data: s ? JSON.parse(s.data) : null });
          }
          if (m === 'PUT') {
            const body = await readJson(req, 5_100_000);
            try {
              const r = accounts.putSnapshot(user.id, Number(body.baseVersion ?? -1), JSON.stringify(body.data ?? null));
              return reply(r);
            } catch (e) {
              if (e instanceof AccountError && e.code === 'conflict') {
                const s = accounts.getSnapshot(user.id);
                return reply({ error: e.message, version: s?.version ?? 0, data: s ? JSON.parse(s.data) : null }, 409);
              }
              throw e;
            }
          }
        }
        if (m === 'POST' && path === '/api/billing/checkout') {
          if (!deps.billing) return reply({ error: 'Billing is not set up yet.' }, 503);
          const body = await readJson(req, 2000);
          if (body.plan !== 'pro' && body.plan !== 'athlete') return reply({ error: 'Choose Pro or Athlete.' }, 400);
          const url2 = await deps.billing.createCheckout(user, body.plan, accounts.getSubscription(user.id)?.customerId);
          return reply({ url: url2 });
        }
        if (m === 'POST' && path === '/api/billing/portal') {
          const sub = accounts.getSubscription(user.id);
          if (!deps.billing || !sub?.customerId) return reply({ error: 'No subscription to manage.' }, 404);
          return reply({ url: await deps.billing.createPortal(sub.customerId) });
        }
      }
      return reply({ error: 'Not found.' }, 404);
    } catch (e) {
      if (e instanceof AccountError) return reply({ error: e.message }, STATUS[e.code]);
      if (e instanceof UpstreamError) return reply({ error: 'A food database did not answer. Try again in a moment.' }, 503);
      return reply({ error: 'Something went wrong. Try again.' }, 500);
    }
  };
}
