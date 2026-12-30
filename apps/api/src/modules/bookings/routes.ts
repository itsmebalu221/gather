import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { permit, audit } from '../../core/tenant.js';
import { authenticated, verified } from '../../core/security.js';
import { accessibleEvent } from '../events/service.js';
import { requestRefund } from '../payments/service.js';
export const bookingSupportRouter = Router();
bookingSupportRouter.post(
  '/events/:eventSlug/waitlist',
  authenticated,
  verified,
  async (req, res) => {
    const input = z.object({ invitationToken: z.string().optional() }).parse(req.body);
    const e = await accessibleEvent(param(req, 'eventSlug'), req.user!.id, input.invitationToken);
    assert(
      e.status === 'REGISTRATION_OPEN' && e.endAt > new Date(),
      409,
      'REGISTRATION_CLOSED',
      'Registration is closed.',
    );
    const row = await db.waitlistEntry.upsert({
      where: { eventId_userId: { eventId: e.id, userId: req.user!.id } },
      update: { status: 'WAITING' },
      create: { organizationId: e.organizationId, eventId: e.id, userId: req.user!.id },
    });
    ok(res, { id: row.id, status: row.status });
  },
);
bookingSupportRouter.post(
  '/me/bookings/:id/refund-request',
  authenticated,
  verified,
  async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(10).max(2000) }).parse(req.body);
    const booking = await db.booking.findFirst({
      where: { id: param(req, 'id'), userId: req.user!.id, status: 'CONFIRMED', total: { gt: 0 } },
    });
    assert(booking, 404, 'NOT_FOUND', 'A confirmed paid booking was not found.');
    const request = await db.refundRequest.upsert({
      where: { bookingId: booking.id },
      update: {},
      create: { organizationId: booking.organizationId, bookingId: booking.id, reason },
    });
    ok(res, request);
  },
);
export const refundRequestRouter = Router({ mergeParams: true });
refundRequestRouter.get('/refund-requests', permit('finance.view'), async (req, res) =>
  ok(
    res,
    await db.refundRequest.findMany({
      where: { organizationId: req.tenant!.organizationId },
      include: {
        booking: {
          include: {
            user: { select: { name: true, email: true } },
            event: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ),
);
refundRequestRouter.post(
  '/refund-requests/:id/resolve',
  permit('finance.refund'),
  async (req, res) => {
    const input = z
      .object({ approve: z.boolean(), resolution: z.string().min(5).max(200) })
      .parse(req.body);
    const row = await db.refundRequest.findFirst({
      where: { id: param(req, 'id'), organizationId: req.tenant!.organizationId },
      include: { booking: { include: { payments: { where: { status: 'SUCCESS' } } } } },
    });
    assert(row, 404, 'NOT_FOUND', 'Refund request not found.');
    assert(
      row.status === 'REQUESTED',
      409,
      'REQUEST_RESOLVED',
      'This request has already been reviewed.',
    );
    if (input.approve) {
      const payment = row.booking.payments[0];
      assert(payment, 409, 'NOT_REFUNDABLE', 'A successful payment was not found.');
      await requestRefund(req.tenant!, payment.id, {
        amount: payment.amount.toFixed(2),
        reason: input.resolution,
        idempotencyKey: row.id,
      });
    }
    ok(
      res,
      await transaction(async (tx) => {
        const result = await tx.refundRequest.update({
          where: { id: row.id },
          data: {
            status: input.approve ? 'APPROVED' : 'DECLINED',
            resolution: input.resolution,
            resolvedAt: new Date(),
          },
        });
        await audit(tx, req.tenant!, 'refund_request.reviewed', 'RefundRequest', row.id, {
          approved: input.approve,
        });
        await tx.notification.create({
          data: {
            userId: row.booking.userId,
            organizationId: row.organizationId,
            title: input.approve ? 'Refund approved' : 'Refund request reviewed',
            body: input.resolution,
          },
        });
        return result;
      }),
    );
  },
);
