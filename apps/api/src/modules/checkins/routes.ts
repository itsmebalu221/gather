import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok } from '../../core/http.js';
import { audit, permit } from '../../core/tenant.js';
export const checkinRouter = Router({ mergeParams: true });
checkinRouter.get('/tickets', permit('ticket.checkin'), async (req, res) => {
  ok(
    res,
    await db.ticket.findMany({
      where: { organizationId: req.tenant!.organizationId },
      include: {
        checkIn: true,
        registration: {
          include: {
            attendee: true,
            event: { select: { title: true } },
            booking: { include: { ticketType: { select: { name: true } } } },
          },
        },
      },
      take: 100,
      orderBy: { createdAt: 'desc' },
    }),
  );
});
checkinRouter.post('/checkins', permit('ticket.checkin'), async (req, res) => {
  const { reference, eventId } = z
    .object({ reference: z.string().min(30).max(100), eventId: z.string().optional() })
    .parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { reference, organizationId: req.tenant!.organizationId },
        include: { registration: { include: { attendee: true, event: true, booking: true } } },
      });
      assert(ticket, 404, 'INVALID_TICKET', 'Ticket not found in this workspace.');
      assert(
        !eventId || ticket.registration.eventId === eventId,
        409,
        'WRONG_EVENT',
        'This ticket is for another event.',
      );
      assert(
        ticket.registration.booking.status === 'CONFIRMED' &&
          ticket.registration.status === 'CONFIRMED' &&
          ticket.status === 'VALID' &&
          !['CANCELLED', 'ARCHIVED'].includes(ticket.registration.event.status),
        409,
        'INVALID_TICKET',
        'This ticket is not valid for check-in.',
      );
      const changed = await tx.ticket.updateMany({
        where: { id: ticket.id, organizationId: req.tenant!.organizationId, status: 'VALID' },
        data: { status: 'CHECKED_IN' },
      });
      assert(
        changed.count === 1,
        409,
        'ALREADY_CHECKED_IN',
        'This ticket has already been checked in.',
      );
      await tx.registration.update({
        where: { id: ticket.registrationId },
        data: { status: 'CHECKED_IN' },
      });
      const checkin = await tx.checkIn.create({
        data: {
          organizationId: req.tenant!.organizationId,
          ticketId: ticket.id,
          checkedBy: req.user!.id,
        },
      });
      await audit(tx, req.tenant!, 'ticket.checked_in', 'Ticket', ticket.id);
      return {
        ...checkin,
        attendee: ticket.registration.attendee.name,
        event: ticket.registration.event.title,
      };
    }),
  );
});
