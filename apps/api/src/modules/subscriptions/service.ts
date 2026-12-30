import { db, transaction } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { authorize, audit } from '../../core/tenant.js';
import type { TenantContext } from '../../core/security.js';
import { cashfree } from '../payments/cashfree.js';
import { reconcileOrder } from '../payments/service.js';
import { config } from '../../core/config.js';
export async function renewSubscription(ctx: TenantContext, userId: string) {
  authorize(ctx, 'subscription.manage');
  assert(
    cashfree.available,
    503,
    'GATEWAY_UNAVAILABLE',
    'Subscription checkout needs Cashfree credentials.',
  );
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  assert(
    user.phone && /^\+?[0-9]{10,15}$/.test(user.phone),
    422,
    'PHONE_REQUIRED',
    'Add a valid phone number to your profile first.',
  );
  const invoice = await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Subscription" WHERE "organizationId"=${ctx.organizationId} FOR UPDATE`;
    const s = await tx.subscription.findUniqueOrThrow({
      where: { organizationId: ctx.organizationId },
    });
    assert(
      s.status !== 'SUSPENDED',
      403,
      'SUBSCRIPTION_SUSPENDED',
      'Contact the platform administrator about this subscription.',
    );
    const plan = await tx.subscriptionPlan.findFirst({
      where: { id: s.pendingPlanId || s.planId, active: true },
    });
    assert(plan, 422, 'PLAN_UNAVAILABLE', 'Choose an available plan.');
    const interval = s.pendingInterval || s.interval;
    await tx.subscriptionInvoice.updateMany({
      where: {
        organizationId: ctx.organizationId,
        status: 'PENDING',
        expiresAt: { lt: new Date() },
      },
      data: { status: 'FAILED' },
    });
    const previous = await tx.subscriptionInvoice.findFirst({
      where: {
        organizationId: ctx.organizationId,
        subscriptionId: s.id,
        planId: plan.id,
        interval,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
    });
    if (previous) return previous;
    const result = await tx.subscriptionInvoice.create({
      data: {
        organizationId: ctx.organizationId,
        subscriptionId: s.id,
        planId: plan.id,
        interval,
        amount: interval === 'YEARLY' ? plan.yearlyPrice : plan.monthlyPrice,
        gatewayOrderId: `sub_${crypto.randomUUID().replaceAll('-', '')}`,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    await audit(tx, ctx, 'subscription.invoice_created', 'SubscriptionInvoice', result.id);
    return result;
  });
  const current = await cashfree.findOrder(invoice.gatewayOrderId);
  if (current?.order_status === 'PAID') {
    await reconcileOrder(invoice.gatewayOrderId);
    return { status: 'CONFIRMED', returnPath: `/org/${ctx.slug}/subscription` };
  }
  const order =
    current ||
    (await cashfree.createOrder({
      id: invoice.gatewayOrderId,
      amount: invoice.amount,
      currency: invoice.currency,
      user,
      expiresAt: invoice.expiresAt,
      returnPath: `/org/${ctx.slug}/subscription?payment=return`,
    }));
  assert(
    order.order_status === 'ACTIVE' && order.payment_session_id,
    409,
    'ORDER_CLOSED',
    'This invoice payment is no longer available.',
  );
  await db.subscriptionInvoice.update({
    where: { id: invoice.id },
    data: { paymentSessionId: order.payment_session_id },
  });
  return { paymentSessionId: order.payment_session_id, mode: config.CASHFREE_ENV };
}
export async function reconcileSubscription(ctx: TenantContext) {
  authorize(ctx, 'subscription.manage');
  const invoices = await db.subscriptionInvoice.findMany({
    where: { organizationId: ctx.organizationId, status: 'PENDING' },
    take: 50,
  });
  for (const invoice of invoices) await reconcileOrder(invoice.gatewayOrderId);
  return db.subscription.findUnique({
    where: { organizationId: ctx.organizationId },
    include: { plan: true },
  });
}
