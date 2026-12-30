import { db, type Tx } from './db.js';
import { assert } from './http.js';
export type Entitlements = {
  events: number;
  teamMembers: number;
  registrations: number;
  invitations: number;
  analytics: boolean;
  exports: boolean;
  customRoles: boolean;
  branding: boolean;
  ticketing: boolean;
};
export function subscriptionUsable(
  s: { status: string; trialEndsAt: Date; currentPeriodEnd: Date; graceEndsAt: Date | null },
  now = new Date(),
) {
  if (s.status === 'TRIALING') return s.trialEndsAt > now;
  if (s.status === 'ACTIVE' || s.status === 'CANCELLED') return s.currentPeriodEnd > now;
  return s.status === 'PAST_DUE' && !!s.graceEndsAt && s.graceEndsAt > now;
}
export async function entitlements(organizationId: string, tx: Tx = db) {
  const s = await tx.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  assert(
    s && subscriptionUsable(s),
    402,
    'SUBSCRIPTION_REQUIRED',
    'Your subscription needs attention. Renew to continue.',
  );
  return s.plan.entitlements as unknown as Entitlements;
}
export async function feature(organizationId: string, key: keyof Entitlements, tx: Tx = db) {
  const e = await entitlements(organizationId, tx);
  assert(e[key], 403, 'PLAN_LIMIT', 'This feature is not included in your plan.');
  return e;
}
export async function limit(
  organizationId: string,
  key: 'events' | 'teamMembers' | 'registrations' | 'invitations',
  count: number,
  tx: Tx = db,
) {
  const e = await entitlements(organizationId, tx);
  assert(
    count < e[key],
    403,
    'PLAN_LIMIT',
    `Your plan allows ${e[key]} ${key}. Upgrade to add more.`,
  );
}
