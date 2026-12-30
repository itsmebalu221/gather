import { Router } from 'express';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param, pagination } from '../../core/http.js';
import { audit, permit } from '../../core/tenant.js';
import { limit } from '../../core/entitlements.js';
import { issueTickets } from '../bookings/service.js';
export const registrationRouter = Router({ mergeParams: true });
registrationRouter.get('/registrations', permit('registration.view'), async (req, res) => {
  const { skip, limit: take, page } = pagination(req);
  const where = {
    organizationId: req.tenant!.organizationId,
    ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
    ...(req.query.q
      ? {
          attendee: {
            OR: [
              { name: { contains: String(req.query.q), mode: 'insensitive' as const } },
              { email: { contains: String(req.query.q), mode: 'insensitive' as const } },
            ],
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.registration.findMany({
      where,
      include: {
        attendee: true,
        event: { select: { id: true, title: true } },
        ticket: true,
        booking: { select: { reference: true, status: true, total: true, currency: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    db.registration.count({ where }),
  ]);
  ok(res, items, { total, page, limit: take });
});
registrationRouter.post(
  '/registrations/:id/approve',
  permit('registration.approve'),
  async (req, res) => {
    ok(
      res,
      await transaction(async (tx) => {
        const row = await tx.registration.findFirst({
          where: { id: param(req, 'id'), organizationId: req.tenant!.organizationId },
          include: { booking: { include: { user: true } }, event: true },
        });
        assert(row, 404, 'NOT_FOUND', 'Registration not found.');
        assert(
          row.status === 'PENDING_APPROVAL' && row.booking.status === 'CONFIRMED',
          409,
          'NOT_APPROVABLE',
          'This registration is not awaiting approval.',
        );
        const result = await tx.registration.update({
          where: { id: row.id },
          data: { status: 'CONFIRMED' },
        });
        await issueTickets(tx, row.bookingId, row.organizationId);
        await tx.outboxMessage.upsert({
          where: { dedupeKey: `approval:${row.id}` },
          update: {},
          create: {
            organizationId: row.organizationId,
            userId: row.booking.userId,
            recipient: row.booking.user.email,
            dedupeKey: `approval:${row.id}`,
            subject: `Registration approved: ${row.event.title}`,
            body: 'Your registration has been approved. Your ticket is attached and available in your account.',
            payload: { registrationId: row.id },
          },
        });
        await audit(tx, req.tenant!, 'registration.approved', 'Registration', row.id);
        return result;
      }),
    );
  },
);
