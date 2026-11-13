export type Plan = 'free' | 'pro' | 'athlete';
export const PLANS: Plan[] = ['free', 'pro', 'athlete'];
/** Days a paid plan keeps working after a failed payment before dropping to Free. */
export const GRACE_DAYS = 3;

export interface SubscriptionRow {
  plan: Plan;
  status: string;
  periodEnd: number | null;
}

/** The plan a person actually gets right now. Active and trialing count; past_due keeps working for the grace period. */
export function entitledPlan(sub: SubscriptionRow | null, now: number): Plan {
  if (!sub || sub.plan === 'free') return 'free';
  if (sub.status === 'active' || sub.status === 'trialing') return sub.periodEnd === null || sub.periodEnd + GRACE_DAYS * 86400_000 > now ? sub.plan : 'free';
  if (sub.status === 'past_due' && sub.periodEnd !== null && sub.periodEnd + GRACE_DAYS * 86400_000 > now) return sub.plan;
  return 'free';
}
