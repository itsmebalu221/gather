import { ensureInvoice } from '../billing/service.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { audit, authorize, TenantRepository } from '../../core/tenant.js';
import { digest, type TenantContext } from '../../core/security.js';
import { addBillingPeriod } from '../../core/calendar.js';
import { cashfree, GatewayError } from './cashfree.js';
import { confirmBooking } from '../bookings/service.js';
export async function checkoutBooking(id: string, userId: string) {
  assert(cashfree.available, 503, 'GATEWAY_UNAVAILABLE', 'Online payments are not configured.');
  const payment = await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id=${id} FOR UPDATE`;
    const booking = await tx.booking.findFirst({ where: { id, userId }, include: { user: true } });
    assert(booking, 404, 'NOT_FOUND', 'Booking not found.');
    assert(
      booking.user.phone && /^\+?[0-9]{10,15}$/.test(booking.user.phone),
      422,
      'PHONE_REQUIRED',
      'Add a valid phone number to your profile before payment.',
    );
    assert(
      !['CANCELLED', 'ARCHIVED'].includes(
        (await tx.event.findUniqueOrThrow({ where: { id: booking.eventId } })).status,
      ),
      409,
      'EVENT_CLOSED',
      'This event cannot accept payments.',
    );
    assert(
      booking.status === 'PENDING' && booking.expiresAt && booking.expiresAt > new Date(),
      409,
      'BOOKING_EXPIRED',
      'This reservation has expired.',
    );
    return tx.payment.upsert({
      where: { gatewayOrderId: `booking_${booking.id}` },
      update: {},
      create: {
        organizationId: booking.organizationId,
        bookingId: id,
        gatewayOrderId: `booking_${booking.id}`,
        amount: booking.total,
        currency: booking.currency,
      },
      include: { booking: { include: { user: true } } },
    });
  });
  if (payment.paymentSessionId)
    return {
      paymentSessionId: payment.paymentSessionId,
      mode: process.env.CASHFREE_ENV || 'sandbox',
    };
  const existing = await cashfree.findOrder(payment.gatewayOrderId);
  if (existing?.order_status === 'PAID') {
    await reconcileOrder(payment.gatewayOrderId);
    return { status: 'CONFIRMED' };
  }
  const order =
    existing ||
    (await cashfree.createOrder({
      id: payment.gatewayOrderId,
      amount: payment.amount,
      currency: payment.currency,
      user: payment.booking.user,
      expiresAt: payment.booking.expiresAt!,
      returnPath: '/app/bookings?payment=return',
    }));
  assert(
    String(order.order_id) === payment.gatewayOrderId &&
      new Prisma.Decimal(order.order_amount).equals(payment.amount) &&
      order.order_currency === payment.currency,
    502,
    'PAYMENT_MISMATCH',
    'The gateway order does not match this reservation.',
  );
  assert(
    order.order_status === 'ACTIVE' && order.payment_session_id,
    409,
    'ORDER_CLOSED',
    'This payment order has expired or is no longer available.',
  );
  await db.payment.update({
    where: { id: payment.id },
    data: { paymentSessionId: order.payment_session_id },
  });
  return {
    paymentSessionId: order.payment_session_id,
    mode: process.env.CASHFREE_ENV || 'sandbox',
  };
}
const webhook = z.object({
  type: z.string(),
  data: z.object({
    order: z.object({
      order_id: z.string(),
      order_amount: z.union([z.string(), z.number()]),
      order_currency: z.string(),
    }),
    payment: z.object({
      cf_payment_id: z.union([z.string(), z.number()]),
      payment_status: z.string(),
      payment_amount: z.union([z.string(), z.number()]),
      payment_currency: z.string(),
    }),
  }),
});
export async function settleOrder(
  orderId: string,
  amount: string,
  currency: string,
  gatewayPaymentId: string,
  receiptId: string,
) {
  return transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`;
    if (await tx.webhookReceipt.findUnique({ where: { id: receiptId } }))
      return { duplicate: true };
    const payment = await tx.payment.findUnique({ where: { gatewayOrderId: orderId } });
    if (payment) {
      assert(
        payment.amount.equals(amount) && payment.currency === currency,
        409,
        'PAYMENT_MISMATCH',
        'Order amount or currency does not match.',
      );
      if (payment.status !== 'SUCCESS' && payment.status !== 'REFUNDED') {
        const booking = await tx.booking.findUniqueOrThrow({ where: { id: payment.bookingId } });
        assert(
          booking.status === 'PENDING' || booking.status === 'CONFIRMED',
          409,
          'BOOKING_CLOSED',
          'Payment arrived for a closed booking; reconciliation is required.',
        );
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'SUCCESS', gatewayPaymentId },
        });
        await confirmBooking(tx, payment.bookingId, payment.organizationId);
        await ensureInvoice(tx, 'EVENT', payment.id);
        await tx.activityLog.create({
          data: {
            organizationId: payment.organizationId,
            action: 'payment.confirmed',
            entity: 'Payment',
            entityId: payment.id,
            metadata: { gatewayPaymentId },
          },
        });
      }
    } else {
      const invoice = await tx.subscriptionInvoice.findUnique({
        where: { gatewayOrderId: orderId },
        include: { subscription: true },
      });
      assert(invoice, 404, 'ORDER_NOT_FOUND', 'Unknown payment order.');
      await tx.$queryRaw`SELECT id FROM "Subscription" WHERE id=${invoice.subscriptionId} AND "organizationId"=${invoice.organizationId} FOR UPDATE`;
      assert(
        invoice.amount.equals(amount) && invoice.currency === currency,
        409,
        'PAYMENT_MISMATCH',
        'Invoice amount or currency does not match.',
      );
      if (invoice.status !== 'SUCCESS') {
        const start = new Date(
          Math.max(Date.now(), invoice.subscription.currentPeriodEnd.getTime()),
        );
        const end = addBillingPeriod(start, invoice.interval);
        await tx.subscriptionInvoice.update({
          where: { id: invoice.id },
          data: { status: 'SUCCESS', paidAt: new Date() },
        });
        await tx.subscription.update({
          where: { id: invoice.subscriptionId },
          data: {
            status: invoice.subscription.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
            planId: invoice.planId,
            pendingPlanId: null,
            pendingInterval: null,
            interval: invoice.interval,
            currentPeriodEnd: end,
            graceEndsAt: null,
            cancelAtPeriodEnd: false,
          },
        });
        await ensureInvoice(tx, 'SUBSCRIPTION', invoice.id);
        await tx.activityLog.create({
          data: {
            organizationId: invoice.organizationId,
            action: 'subscription.renewed',
            entity: 'SubscriptionInvoice',
            entityId: invoice.id,
          },
        });
      }
    }
    await tx.webhookReceipt.create({ data: { id: receiptId, type: 'PAYMENT_SUCCESS' } });
    return { processed: true };
  });
}
export async function processPaymentWebhook(body: unknown) {
  const input = webhook.parse(body);
  const attempt = input.data.payment,
    orderData = input.data.order;
  const record = await db.payment.findUnique({ where: { gatewayOrderId: orderData.order_id } });
  if (record) {
    assert(
      record.amount.equals(String(orderData.order_amount)) &&
        record.currency === orderData.order_currency &&
        record.amount.equals(String(attempt.payment_amount)) &&
        record.currency === attempt.payment_currency,
      409,
      'PAYMENT_MISMATCH',
      'Payment does not match the stored order.',
    );
    const savedAttempt = await db.paymentAttempt.upsert({
      where: { gatewayPaymentId: String(attempt.cf_payment_id) },
      create: {
        organizationId: record.organizationId,
        paymentId: record.id,
        gatewayPaymentId: String(attempt.cf_payment_id),
        status: attempt.payment_status,
        amount: String(attempt.payment_amount),
        currency: attempt.payment_currency,
      },
      update: {},
    });
    assert(
      savedAttempt.paymentId === record.id && savedAttempt.organizationId === record.organizationId,
      409,
      'PAYMENT_MISMATCH',
      'Gateway payment reference belongs to a different order.',
    );
    if (attempt.payment_status === 'SUCCESS')
      await db.paymentAttempt.update({
        where: { gatewayPaymentId: String(attempt.cf_payment_id) },
        data: { status: 'SUCCESS' },
      });
  }
  if (input.type !== 'PAYMENT_SUCCESS_WEBHOOK' || input.data.payment.payment_status !== 'SUCCESS')
    return { ignored: true };
  const { order, payment } = input.data;
  assert(
    new Prisma.Decimal(payment.payment_amount).equals(order.order_amount) &&
      payment.payment_currency === order.order_currency,
    409,
    'PAYMENT_MISMATCH',
    'Payment does not match order.',
  );
  return settleOrder(
    order.order_id,
    String(order.order_amount),
    order.order_currency,
    String(payment.cf_payment_id),
    `cf_${payment.cf_payment_id}_SUCCESS`,
  );
}
export async function reconcileBooking(id: string, userId: string) {
  const booking = await db.booking.findFirst({
    where: { id, userId },
    include: { payments: true },
  });
  assert(booking, 404, 'NOT_FOUND', 'Booking not found.');
  const payment = booking.payments[0];
  assert(payment, 404, 'ORDER_NOT_FOUND', 'No payment order exists for this booking.');
  await reconcileOrder(payment.gatewayOrderId);
  return db.booking.findUnique({ where: { id } });
}
export async function reconcileOrder(orderId: string) {
  const order = await cashfree.findOrder(orderId);
  if (!order) return { status: 'NOT_FOUND' };
  if (order.order_status === 'PAID') {
    const attempts = await cashfree.payments(orderId);
    assert(
      Array.isArray(attempts),
      502,
      'INVALID_GATEWAY_RESPONSE',
      'Invalid payment reconciliation response.',
    );
    const successful = attempts.find((p: any) => p.payment_status === 'SUCCESS');
    assert(
      successful,
      502,
      'PAYMENT_UNVERIFIED',
      'The gateway has not supplied a successful payment reference.',
    );
    assert(
      String(successful.order_id) === orderId &&
        new Prisma.Decimal(successful.payment_amount).equals(String(order.order_amount)) &&
        successful.payment_currency === order.order_currency,
      502,
      'PAYMENT_MISMATCH',
      'Reconciled payment does not match the order.',
    );
    await processPaymentWebhook({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: { order, payment: successful },
    });
  }
  return { status: String(order.order_status) };
}
export async function requestRefund(
  ctx: TenantContext,
  id: string,
  input: { amount: string; reason: string; idempotencyKey: string },
) {
  authorize(ctx, 'finance.refund');
  const refund = await transaction(async (tx) => {
    const payment = await new TenantRepository(ctx, tx).payment(id);
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id=${id} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
    const gatewayRefundId = `ref_${digest(`${id}:${input.idempotencyKey}`).slice(0, 28)}`;
    const previous = await tx.refund.findUnique({ where: { gatewayRefundId } });
    if (previous) {
      assert(
        previous.amount.equals(input.amount) && previous.reason === input.reason,
        409,
        'IDEMPOTENCY_CONFLICT',
        'Refund request key already used.',
      );
      return { ...previous, gatewayOrderId: payment.gatewayOrderId };
    }
    assert(
      payment.status === 'SUCCESS',
      409,
      'PAYMENT_NOT_REFUNDABLE',
      'Only successful payments can be refunded.',
    );
    const sum = payment.refunds
      .filter((r) => r.status !== 'FAILED')
      .reduce((n, r) => n.add(r.amount), new Prisma.Decimal(0));
    const amount = new Prisma.Decimal(input.amount);
    assert(
      amount.gt(0) && sum.add(amount).lte(payment.amount),
      422,
      'REFUND_AMOUNT',
      'Refund exceeds the remaining payment amount.',
    );
    const row = await tx.refund.create({
      data: {
        organizationId: ctx.organizationId,
        paymentId: id,
        amount,
        reason: input.reason,
        gatewayRefundId,
      },
    });
    await audit(tx, ctx, 'refund.requested', 'Refund', row.id);
    return { ...row, gatewayOrderId: payment.gatewayOrderId };
  });
  if (refund.status === 'SUCCESS') return refund;
  let result;
  try {
    result = await cashfree.refund(
      refund.gatewayOrderId,
      refund.gatewayRefundId,
      refund.amount,
      input.reason,
    );
  } catch (error) {
    if (error instanceof GatewayError && [400, 422].includes(error.upstreamStatus))
      await applyRefundResult(refund.gatewayRefundId, 'FAILED');
    throw error;
  }
  await applyRefundResult(refund.gatewayRefundId, result.refund_status);
  return db.refund.findUnique({ where: { id: refund.id } });
}
export async function applyRefundResult(gatewayRefundId: string, status: string) {
  if (
    ![
      'SUCCESS',
      'FAILED',
      'PENDING',
      'PENDING_APPROVAL',
      'REJECTED',
      'CANCELLED',
      'ONHOLD',
    ].includes(status)
  )
    return;
  await transaction(async (tx) => {
    const refund = await tx.refund.findUnique({
      where: { gatewayRefundId },
      include: { payment: true },
    });
    if (!refund || refund.status === 'SUCCESS') return;
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id=${refund.paymentId} AND "organizationId"=${refund.organizationId} FOR UPDATE`;
    await tx.refund.update({
      where: { id: refund.id },
      data: { status: ['CANCELLED', 'REJECTED'].includes(status) ? 'FAILED' : status },
    });
    if (status === 'SUCCESS') {
      const total = await tx.refund.aggregate({
        where: { paymentId: refund.paymentId, status: 'SUCCESS' },
        _sum: { amount: true },
      });
      if (total._sum.amount?.gte(refund.payment.amount)) {
        const booking = await tx.booking.findUniqueOrThrow({
          where: { id: refund.payment.bookingId },
        });
        if (booking.status !== 'REFUNDED')
          await tx.ticketType.update({
            where: {
              id_organizationId: {
                id: booking.ticketTypeId,
                organizationId: refund.organizationId,
              },
            },
            data: { sold: { decrement: booking.quantity } },
          });
        await tx.payment.update({ where: { id: refund.paymentId }, data: { status: 'REFUNDED' } });
        await tx.booking.update({
          where: { id: refund.payment.bookingId },
          data: { status: 'REFUNDED' },
        });
        await tx.registration.updateMany({
          where: { bookingId: refund.payment.bookingId, organizationId: refund.organizationId },
          data: { status: 'REFUNDED' },
        });
        await tx.ticket.updateMany({
          where: {
            organizationId: refund.organizationId,
            registration: { bookingId: refund.payment.bookingId },
          },
          data: { status: 'REFUNDED' },
        });
      }
      await tx.activityLog.create({
        data: {
          organizationId: refund.organizationId,
          action: 'refund.confirmed',
          entity: 'Refund',
          entityId: refund.id,
        },
      });
      const owner = await tx.booking.findUniqueOrThrow({
        where: { id: refund.payment.bookingId },
        include: { user: true },
      });
      await tx.outboxMessage.upsert({
        where: { dedupeKey: `refund-confirmed:${refund.id}` },
        update: {},
        create: {
          organizationId: refund.organizationId,
          userId: owner.userId,
          dedupeKey: `refund-confirmed:${refund.id}`,
          recipient: owner.user.email,
          subject: 'Your refund is confirmed',
          body: `${refund.payment.currency} ${refund.amount.toFixed(2)} has been refunded for booking ${owner.reference}.`,
        },
      });
    }
  });
}

export async function processRefundWebhook(body: unknown) {
  const refund = z
    .object({
      refund_id: z.string(),
      refund_status: z.string(),
      order_id: z.string(),
      refund_amount: z.union([z.string(), z.number()]),
      refund_currency: z.string(),
    })
    .parse((body as any)?.data?.refund);
  const row = await db.refund.findUnique({
    where: { gatewayRefundId: refund.refund_id },
    include: { payment: true },
  });
  assert(row, 404, 'REFUND_NOT_FOUND', 'Unknown refund reference.');
  assert(
    row.payment.gatewayOrderId === refund.order_id &&
      row.amount.equals(String(refund.refund_amount)) &&
      row.payment.currency === refund.refund_currency,
    409,
    'REFUND_MISMATCH',
    'Refund does not match the stored payment.',
  );
  await applyRefundResult(refund.refund_id, refund.refund_status);
  return { processed: true };
}
