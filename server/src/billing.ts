import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Accounts } from './accounts.js';
import type { Plan } from './plans.js';

export interface BillingConfig {
  secretKey: string;
  webhookSecret: string;
  prices: { pro: string; athlete: string };
  /** Where Stripe sends people back to, for example https://app.example.com */
  appUrl: string;
}

const form = (obj: Record<string, string>) => new URLSearchParams(obj).toString();

export function createBilling(cfg: BillingConfig, f: typeof fetch = fetch, now: () => number = Date.now) {
  async function stripe(method: string, path: string, body?: Record<string, string>): Promise<any> {
    const res = await f(`https://api.stripe.com/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${cfg.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body ? form(body) : undefined,
    });
    if (!res.ok) throw new Error(`stripe ${res.status}`);
    return res.json();
  }

  const planForPrice = (priceId: string | undefined): Plan | null => (priceId === cfg.prices.pro ? 'pro' : priceId === cfg.prices.athlete ? 'athlete' : null);

  return {
    planForPrice,

    async createCheckout(user: { id: string; email: string }, plan: Exclude<Plan, 'free'>, customerId?: string | null): Promise<string> {
      const body: Record<string, string> = {
        mode: 'subscription',
        'line_items[0][price]': cfg.prices[plan],
        'line_items[0][quantity]': '1',
        client_reference_id: user.id,
        'subscription_data[metadata][user_id]': user.id,
        success_url: `${cfg.appUrl}/?billing=success`,
        cancel_url: `${cfg.appUrl}/?billing=cancelled`,
      };
      if (customerId) body.customer = customerId;
      else body.customer_email = user.email;
      const s = await stripe('POST', '/checkout/sessions', body);
      return s.url as string;
    },

    async createPortal(customerId: string): Promise<string> {
      const s = await stripe('POST', '/billing_portal/sessions', { customer: customerId, return_url: `${cfg.appUrl}/` });
      return s.url as string;
    },

    /** Cancels every live subscription for a customer. Used before an account is deleted. */
    async cancelAll(customerId: string): Promise<void> {
      const list = await stripe('GET', `/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=20`);
      for (const sub of list.data ?? []) {
        if (sub.status !== 'canceled' && sub.status !== 'incomplete_expired') await stripe('DELETE', `/subscriptions/${sub.id}`);
      }
    },

    /** Checks the Stripe-Signature header (HMAC-SHA256 over "timestamp.body", within 5 minutes). Returns the event or null. */
    verifyWebhook(rawBody: string, header: string | null): { id: string; type: string; created: number; data: { object: any } } | null {
      if (!header) return null;
      const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
      const t = Number(parts.t);
      const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
      if (!Number.isFinite(t) || sigs.length === 0 || Math.abs(now() / 1000 - t) > 300) return null;
      const expected = createHmac('sha256', cfg.webhookSecret).update(`${t}.${rawBody}`).digest('hex');
      const ok = sigs.some((s) => s.length === expected.length && timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
      if (!ok) return null;
      try {
        return JSON.parse(rawBody);
      } catch {
        return null;
      }
    },
  };
}

export type Billing = ReturnType<typeof createBilling>;

/** Applies one verified Stripe event to the account database. Repeats and out-of-order events are harmless. */
export function applyStripeEvent(accounts: Accounts, billing: Billing, event: { id: string; type: string; created: number; data: { object: any } }): 'applied' | 'ignored' | 'duplicate' {
  if (!accounts.claimBillingEvent(event.id)) return 'duplicate';
  const obj = event.data.object;
  const eventAt = event.created * 1000;

  if (event.type === 'checkout.session.completed') {
    const userId = obj.client_reference_id as string | undefined;
    if (!userId || !obj.customer) return 'ignored';
    const cur = accounts.getSubscription(userId);
    accounts.setSubscription(userId, { plan: cur?.plan ?? 'free', status: cur?.status ?? 'incomplete', periodEnd: cur?.periodEnd ?? null, customerId: obj.customer }, Math.max(cur?.eventAt ?? 0, 0));
    return 'applied';
  }

  if (event.type.startsWith('customer.subscription.')) {
    const userId = (obj.metadata?.user_id as string | undefined) ?? accounts.userIdForCustomer(obj.customer);
    if (!userId) return 'ignored';
    const item = obj.items?.data?.[0];
    const plan = event.type === 'customer.subscription.deleted' ? 'free' : billing.planForPrice(item?.price?.id);
    if (!plan) return 'ignored';
    const end = obj.current_period_end ?? item?.current_period_end;
    accounts.setSubscription(userId, { plan, status: event.type === 'customer.subscription.deleted' ? 'canceled' : String(obj.status), periodEnd: typeof end === 'number' ? end * 1000 : null, customerId: obj.customer ?? null }, eventAt);
    return 'applied';
  }
  return 'ignored';
}
