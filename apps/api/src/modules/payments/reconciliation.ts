import { db, transaction } from '../../core/db.js';
import { cashfree } from './cashfree.js';
import { reconcileOrder, applyRefundResult } from './service.js';
import { logger } from '../../core/http.js';
export async function reconcileReservations() {
  const bookings = await db.booking.findMany({
    where: { status: 'PENDING', expiresAt: { lt: new Date() } },
    include: { payments: true },
    orderBy: { expiresAt: 'asc' },
    take: 100,
  });
  for (const booking of bookings)
    try {
      let releasable = true;
      for (const p of booking.payments) {
        if (!cashfree.available) {
          releasable = false;
          continue;
        }
        const remote = await reconcileOrder(p.gatewayOrderId);
        if (!['EXPIRED', 'TERMINATED', 'NOT_FOUND'].includes(remote.status)) releasable = false;
        if (remote.status === 'NOT_FOUND' && booking.expiresAt!.getTime() > Date.now() - 120000)
          releasable = false;
      }
      if (!releasable) continue;
      await transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Booking" WHERE id=${booking.id} AND "organizationId"=${booking.organizationId} FOR UPDATE`;
        const current = await tx.booking.findFirst({
          where: { id: booking.id, organizationId: booking.organizationId, status: 'PENDING' },
        });
        if (!current) return;
        await tx.ticketType.update({
          where: {
            id_organizationId: { id: booking.ticketTypeId, organizationId: booking.organizationId },
          },
          data: { reserved: { decrement: booking.quantity } },
        });
        await tx.booking.update({ where: { id: booking.id }, data: { status: 'EXPIRED' } });
        await tx.payment.updateMany({
          where: {
            organizationId: booking.organizationId,
            bookingId: booking.id,
            status: 'PENDING',
          },
          data: { status: 'FAILED' },
        });
        await tx.registration.updateMany({
          where: { organizationId: booking.organizationId, bookingId: booking.id },
          data: { status: 'EXPIRED' },
        });
      });
    } catch (err) {
      logger.error({ err, bookingId: booking.id }, 'Reservation reconciliation failed');
    }
}
export async function reconcilePendingInvoices() {
  if (!cashfree.available) return;
  const invoices = await db.subscriptionInvoice.findMany({
    where: { status: 'PENDING', createdAt: { lt: new Date(Date.now() - 60000) } },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });
  for (const invoice of invoices)
    try {
      const remote = await reconcileOrder(invoice.gatewayOrderId);
      if (
        ['EXPIRED', 'TERMINATED'].includes(remote.status) ||
        (remote.status === 'NOT_FOUND' && invoice.expiresAt.getTime() < Date.now() - 120000)
      )
        await db.subscriptionInvoice.updateMany({
          where: { id: invoice.id, organizationId: invoice.organizationId, status: 'PENDING' },
          data: { status: 'FAILED' },
        });
    } catch (err) {
      logger.error({ err, invoiceId: invoice.id }, 'Subscription invoice reconciliation failed');
    }
}
export async function reconcileRefunds() {
  if (!cashfree.available) return;
  const refunds = await db.refund.findMany({
    where: { status: { in: ['PENDING', 'PENDING_APPROVAL', 'ONHOLD'] } },
    include: { payment: true },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const refund of refunds)
    try {
      const remote = await cashfree.refunds(refund.payment.gatewayOrderId);
      const match = remote.find((r: any) => r.refund_id === refund.gatewayRefundId);
      if (match) await applyRefundResult(refund.gatewayRefundId, match.refund_status);
      else if (refund.createdAt.getTime() < Date.now() - 120000) {
        const retried = await cashfree.refund(
          refund.payment.gatewayOrderId,
          refund.gatewayRefundId,
          refund.amount,
          refund.reason,
        );
        await applyRefundResult(refund.gatewayRefundId, retried.refund_status);
      }
    } catch (err) {
      logger.error({ err, refundId: refund.id }, 'Refund reconciliation failed');
    }
}
