import { renewSubscription, reconcileSubscription } from '../subscriptions/service.js';
import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok } from '../../core/http.js';
import { audit, permit } from '../../core/tenant.js';
import { cashfree, CashfreeSubscriptionService } from '../payments/cashfree.js';
export const subscriptionRouter = Router({ mergeParams: true });
subscriptionRouter.get('/subscription', permit('subscription.manage'), async (req, res) => {
  const subscription = await db.subscription.findUnique({
    where: { organizationId: req.tenant!.organizationId },
    include: { plan: true, invoices: { orderBy: { createdAt: 'desc' }, take: 50 } },
  });
  ok(res, {
    subscription,
    plans: await db.subscriptionPlan.findMany({
      where: { active: true },
      orderBy: { monthlyPrice: 'asc' },
    }),
    billingMode: new CashfreeSubscriptionService().billingMode,
    gatewayConfigured: cashfree.available,
  });
});
subscriptionRouter.patch('/subscription', permit('subscription.manage'), async (req, res) => {
  const input = z
    .object({ planId: z.string(), interval: z.enum(['MONTHLY', 'YEARLY']) })
    .parse(req.body);
  const plan = await db.subscriptionPlan.findFirst({ where: { id: input.planId, active: true } });
  assert(plan, 422, 'INVALID_PLAN', 'Plan not found.');
  ok(
    res,
    await transaction(async (tx) => {
      const s = await tx.subscription.update({
        where: { organizationId: req.tenant!.organizationId },
        data: { pendingPlanId: plan.id, pendingInterval: input.interval },
      });
      await audit(tx, req.tenant!, 'subscription.plan_scheduled', 'Subscription', s.id);
      return s;
    }),
  );
});
subscriptionRouter.post('/subscription/cancel', permit('subscription.manage'), async (req, res) => {
  ok(
    res,
    await transaction(async (tx) => {
      const s = await tx.subscription.update({
        where: { organizationId: req.tenant!.organizationId },
        data: { cancelAtPeriodEnd: true },
      });
      await audit(tx, req.tenant!, 'subscription.cancel_scheduled', 'Subscription', s.id);
      return s;
    }),
  );
});
subscriptionRouter.post('/subscription/renew', permit('subscription.manage'), async (req, res) =>
  ok(res, await renewSubscription(req.tenant!, req.user!.id)),
);
subscriptionRouter.post(
  '/subscription/reconcile',
  permit('subscription.manage'),
  async (req, res) => ok(res, await reconcileSubscription(req.tenant!)),
);
