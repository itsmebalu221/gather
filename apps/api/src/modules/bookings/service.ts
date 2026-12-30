import { sealMail } from '../../core/encryption.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db, transaction, type Tx } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { digest, opaque } from '../../core/security.js';
import { entitlements, feature } from '../../core/entitlements.js';
import { accessibleEvent } from '../events/service.js';
export const bookingSchema = z.object({
  ticketTypeId: z.string(),
  idempotencyKey: z.uuid(),
  invitationToken: z.string().max(200).optional(),
  attendees: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(100),
        email: z.email().transform((v) => v.toLowerCase()),
        answers: z.record(z.string(), z.string().max(2000)).default({}),
      }),
    )
    .min(1)
    .max(100),
});
export async function issueTickets(tx: Tx, bookingId: string, organizationId: string) {
  const registrations = await tx.registration.findMany({
    where: { bookingId, organizationId, status: 'CONFIRMED' },
    include: { attendee: true, event: true, booking: { include: { user: true } } },
  });
  for (const r of registrations) {
    await tx.ticket.upsert({
      where: { registrationId: r.id },
      update: {},
      create: { organizationId, registrationId: r.id, reference: opaque() },
    });
    if (r.attendee.email !== r.booking.user.email)
      await tx.outboxMessage.upsert({
        where: { dedupeKey: `assigned-ticket:${r.id}` },
        update: {},
        create: {
          organizationId,
          recipient: r.attendee.email,
          dedupeKey: `assigned-ticket:${r.id}`,
          subject: `Your ticket: ${r.event.title}`,
          body: sealMail(
            `A ticket has been booked for ${r.attendee.name}. Your ticket is attached. Sign in with this email and verify it to view it in Gather.`,
          ),
          payload: { registrationId: r.id },
        },
      });
  }
}
export async function confirmBooking(tx: Tx, bookingId: string, organizationId: string) {
  const booking = await tx.booking.findFirstOrThrow({
    where: { id: bookingId, organizationId },
    include: { event: true, user: true },
  });
  if (booking.status === 'CONFIRMED') return booking;
  assert(
    booking.status === 'PENDING',
    409,
    'BOOKING_CLOSED',
    'This reservation is no longer available.',
  );
  await tx.ticketType.update({
    where: { id_organizationId: { id: booking.ticketTypeId, organizationId } },
    data: { reserved: { decrement: booking.quantity }, sold: { increment: booking.quantity } },
  });
  const updated = await tx.booking.update({
    where: { id: booking.id },
    data: { status: 'CONFIRMED', expiresAt: null },
  });
  await tx.registration.updateMany({
    where: { bookingId, organizationId },
    data: {
      status: ['CANCELLED', 'ARCHIVED'].includes(booking.event.status)
        ? 'CANCELLED'
        : booking.event.requiresApproval
          ? 'PENDING_APPROVAL'
          : 'CONFIRMED',
    },
  });
  await issueTickets(tx, bookingId, organizationId);
  await tx.outboxMessage.create({
    data: {
      organizationId,
      userId: booking.userId,
      recipient: booking.user.email,
      subject: `${['CANCELLED', 'ARCHIVED'].includes(booking.event.status) ? 'Payment received for cancelled event' : "You're booked"}: ${booking.event.title}`,
      payload: { bookingId: booking.id },
      body: sealMail(
        `Your booking ${booking.reference} is confirmed. ${['CANCELLED', 'ARCHIVED'].includes(booking.event.status) ? 'This event has been cancelled. Contact the organizer to arrange your refund.' : booking.event.requiresApproval ? 'Your registration is awaiting organizer approval.' : 'Your tickets are attached and available in your Gather account.'}`,
      ),
    },
  });
  await tx.notification.create({
    data: {
      userId: booking.userId,
      organizationId,
      title: 'Booking confirmed',
      body: `${booking.event.title} · ${booking.reference}`,
    },
  });
  return updated;
}
export async function reserveBooking(
  userId: string,
  slug: string,
  input: z.infer<typeof bookingSchema>,
) {
  const requestHash = digest(JSON.stringify({ slug, ...input }));
  const previous = await db.booking.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
  });
  if (previous) {
    assert(
      previous.requestHash === requestHash,
      409,
      'IDEMPOTENCY_CONFLICT',
      'This request key was used for another booking.',
    );
    return previous;
  }
  const accessible = await accessibleEvent(slug, userId, input.invitationToken);
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${accessible.organizationId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${accessible.id} FOR UPDATE`;
    const retry = await tx.booking.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
    });
    if (retry) {
      assert(
        retry.requestHash === requestHash,
        409,
        'IDEMPOTENCY_CONFLICT',
        'Request key already used.',
      );
      return retry;
    }
    const event = await tx.event.findUniqueOrThrow({
      where: { id: accessible.id },
      include: { fields: { where: { active: true } } },
    });
    assert(
      event.status === 'REGISTRATION_OPEN' &&
        event.endAt > new Date() &&
        (!event.registrationDeadline || event.registrationDeadline > new Date()),
      409,
      'REGISTRATION_CLOSED',
      'Registration is closed for this event.',
    );
    const e = await entitlements(event.organizationId, tx);
    const count = await tx.registration.count({
      where: { organizationId: event.organizationId, status: { notIn: ['CANCELLED', 'EXPIRED'] } },
    });
    assert(
      count + input.attendees.length <= e.registrations,
      403,
      'PLAN_LIMIT',
      'This organizer has reached its registration limit.',
    );
    const ticket = await tx.ticketType.findFirst({
      where: {
        id: input.ticketTypeId,
        eventId: event.id,
        organizationId: event.organizationId,
        visible: true,
      },
    });
    assert(ticket, 404, 'TICKET_NOT_FOUND', 'Ticket type not found.');
    const quantity = input.attendees.length;
    assert(
      quantity >= ticket.minPurchase && quantity <= ticket.maxPurchase,
      422,
      'QUANTITY',
      `Choose between ${ticket.minPurchase} and ${ticket.maxPurchase} tickets.`,
    );
    assert(
      (!ticket.salesStart || ticket.salesStart <= new Date()) &&
        (!ticket.salesEnd || ticket.salesEnd > new Date()),
      409,
      'SALES_CLOSED',
      'This ticket is not on sale.',
    );
    assert(
      ticket.quantity - ticket.sold - ticket.reserved >= quantity,
      409,
      'SOLD_OUT',
      'There are not enough tickets available.',
    );
    const accountQuantity = await tx.booking.aggregate({
      where: {
        organizationId: event.organizationId,
        eventId: event.id,
        ticketTypeId: ticket.id,
        userId,
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
      _sum: { quantity: true },
    });
    assert(
      (accountQuantity._sum.quantity || 0) + quantity <= ticket.perAccountLimit,
      409,
      'ACCOUNT_LIMIT',
      'This booking exceeds the ticket limit for your account.',
    );
    const existing = await tx.registration.findMany({
      where: {
        organizationId: event.organizationId,
        eventId: event.id,
        attendee: { email: { in: input.attendees.map((a) => a.email) } },
        status: { notIn: ['CANCELLED', 'EXPIRED', 'REFUNDED'] },
      },
      select: { attendee: { select: { email: true } } },
    });
    assert(
      input.attendees.every(
        (a) =>
          existing.filter((r) => r.attendee.email === a.email).length +
            input.attendees.filter((p) => p.email === a.email).length <=
          ticket.perAttendeeLimit,
      ),
      409,
      'ALREADY_REGISTERED',
      'An attendee is already registered for this event.',
    );
    for (const attendee of input.attendees)
      for (const field of event.fields) {
        const answer = attendee.answers[field.id];
        assert(
          !field.required || !!answer?.trim(),
          422,
          'REQUIRED_ANSWER',
          `${field.label} is required.`,
        );
        assert(
          !answer || field.type !== 'select' || field.options.includes(answer),
          422,
          'INVALID_ANSWER',
          `Choose a valid ${field.label}.`,
        );
        assert(
          !answer || field.type !== 'checkbox' || ['Yes', 'No'].includes(answer),
          422,
          'INVALID_ANSWER',
          `${field.label} must be Yes or No.`,
        );
      }
    const total = new Prisma.Decimal(ticket.price).mul(quantity);
    if (total.gt(0)) await feature(event.organizationId, 'ticketing', tx);
    await tx.ticketType.update({
      where: { id: ticket.id },
      data: { reserved: { increment: quantity } },
    });
    const booking = await tx.booking.create({
      data: {
        organizationId: event.organizationId,
        eventId: event.id,
        userId,
        ticketTypeId: ticket.id,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        reference: `GT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        quantity,
        total,
        currency: ticket.currency,
        expiresAt: new Date(Date.now() + 20 * 60000),
      },
    });
    for (const person of input.attendees) {
      const attendee = await tx.attendee.upsert({
        where: {
          organizationId_email: { organizationId: event.organizationId, email: person.email },
        },
        update: { name: person.name },
        create: { organizationId: event.organizationId, email: person.email, name: person.name },
      });
      const registration = await tx.registration.create({
        data: {
          organizationId: event.organizationId,
          eventId: event.id,
          bookingId: booking.id,
          attendeeId: attendee.id,
          status: 'PENDING_PAYMENT',
        },
      });
      for (const field of event.fields)
        if (person.answers[field.id])
          await tx.registrationAnswer.create({
            data: {
              organizationId: event.organizationId,
              registrationId: registration.id,
              fieldId: field.id,
              value: person.answers[field.id],
            },
          });
    }
    return total.isZero() ? confirmBooking(tx, booking.id, event.organizationId) : booking;
  });
}
export async function releaseBooking(id: string, userId: string) {
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id=${id} FOR UPDATE`;
    const booking = await tx.booking.findFirst({
      where: { id, userId },
      include: { payments: true },
    });
    assert(booking, 404, 'NOT_FOUND', 'Booking not found.');
    if (booking.status === 'CANCELLED') return booking;
    assert(
      booking.status === 'PENDING' || (booking.status === 'CONFIRMED' && booking.total.isZero()),
      409,
      'REFUND_REQUIRED',
      'Contact the organizer to request a refund for this booking.',
    );
    assert(
      booking.payments.length === 0,
      409,
      'PAYMENT_IN_PROGRESS',
      'This payment must be reconciled before cancellation.',
    );
    await tx.ticketType.update({
      where: { id: booking.ticketTypeId },
      data:
        booking.status === 'PENDING'
          ? { reserved: { decrement: booking.quantity } }
          : { sold: { decrement: booking.quantity } },
    });
    await tx.registration.updateMany({
      where: { bookingId: id, organizationId: booking.organizationId },
      data: { status: 'CANCELLED' },
    });
    await tx.ticket.updateMany({
      where: { organizationId: booking.organizationId, registration: { bookingId: id } },
      data: { status: 'CANCELLED' },
    });
    return tx.booking.update({ where: { id }, data: { status: 'CANCELLED' } });
  });
}
