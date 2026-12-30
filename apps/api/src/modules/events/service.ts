import { z } from 'zod';
import type { EventStatus } from '@prisma/client';
import { db, transaction } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { audit, authorize, TenantRepository } from '../../core/tenant.js';
import type { TenantContext } from '../../core/security.js';
import { feature, limit } from '../../core/entitlements.js';
import { eventSchema, slugify } from './validators.js';
export async function createEvent(ctx: TenantContext, input: z.infer<typeof eventSchema>) {
  authorize(ctx, 'event.create');
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${ctx.organizationId} FOR UPDATE`;
    await limit(
      ctx.organizationId,
      'events',
      await tx.event.count({
        where: { organizationId: ctx.organizationId, status: { not: 'ARCHIVED' } },
      }),
      tx,
    );
    const { venue, ticket, fields, schedules, ...base } = input;
    assert(
      !ticket || ticket.quantity <= input.capacity,
      422,
      'CAPACITY',
      'Ticket inventory exceeds event capacity.',
    );
    if (ticket && Number(ticket.price) > 0) await feature(ctx.organizationId, 'ticketing', tx);
    const event = await tx.event.create({
      data: {
        ...base,
        categoryId: base.categoryId || null,
        organizationId: ctx.organizationId,
        slug: `${slugify(input.title)}-${crypto.randomUUID().slice(0, 6)}`,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        registrationDeadline: input.registrationDeadline
          ? new Date(input.registrationDeadline)
          : null,
        venue: { create: venue },
        ticketTypes: ticket ? { create: ticket } : undefined,
        fields: { create: fields.map((f, i) => ({ ...f, order: i })) },
        schedules: { create: schedules.map((s) => ({ ...s })) },
      },
      include: { venue: true, ticketTypes: true },
    });
    await audit(tx, ctx, 'event.created', 'Event', event.id);
    return event;
  });
}
const transitions: Record<EventStatus, EventStatus[]> = {
  DRAFT: ['PUBLISHED', 'REGISTRATION_OPEN', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'REGISTRATION_OPEN', 'CANCELLED'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'CANCELLED', 'ONGOING'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'ONGOING', 'CANCELLED'],
  ONGOING: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
};
export async function transitionEvent(ctx: TenantContext, id: string, status: EventStatus) {
  authorize(ctx, status === 'CANCELLED' ? 'event.cancel' : 'event.publish');
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${id} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
    const event = await new TenantRepository(ctx, tx).event(id);
    assert(
      transitions[event.status].includes(status),
      409,
      'INVALID_TRANSITION',
      `Cannot change ${event.status.toLowerCase().replaceAll('_', ' ')} to ${status.toLowerCase().replaceAll('_', ' ')}.`,
    );
    if (['PUBLISHED', 'REGISTRATION_OPEN'].includes(status)) {
      await feature(ctx.organizationId, 'events', tx);
      assert(
        event.ticketTypes.length && event.startAt > new Date(),
        422,
        'EVENT_INCOMPLETE',
        'Add a ticket type and a future start time before publishing.',
      );
    }
    const updated = await tx.event.update({
      where: { id_organizationId: { id, organizationId: ctx.organizationId } },
      data: { status },
    });
    await audit(tx, ctx, `event.${status.toLowerCase()}`, 'Event', id);
    if (status === 'CANCELLED') {
      const bookings = await tx.booking.findMany({
        where: { organizationId: ctx.organizationId, eventId: id, status: 'CONFIRMED' },
        include: { user: true },
      });
      for (const b of bookings) {
        await tx.outboxMessage.upsert({
          where: { dedupeKey: `event-cancelled:${id}:${b.userId}` },
          update: {},
          create: {
            organizationId: ctx.organizationId,
            userId: b.userId,
            dedupeKey: `event-cancelled:${id}:${b.userId}`,
            recipient: b.user.email,
            subject: `Event cancelled: ${event.title}`,
            body: `${event.title} has been cancelled. Contact the organizer about your booking ${b.reference}. Paid refunds are reviewed separately.`,
          },
        });
        await tx.notification.create({
          data: {
            organizationId: ctx.organizationId,
            userId: b.userId,
            title: 'Event cancelled',
            body: event.title,
          },
        });
      }
      await tx.registration.updateMany({
        where: {
          organizationId: ctx.organizationId,
          eventId: id,
          status: { notIn: ['REFUNDED', 'EXPIRED', 'CANCELLED'] },
        },
        data: { status: 'CANCELLED' },
      });
      await tx.ticket.updateMany({
        where: { organizationId: ctx.organizationId, registration: { eventId: id } },
        data: { status: 'CANCELLED' },
      });
    }
    return updated;
  });
}
export const publicEventWhere = {
  visibility: 'PUBLIC' as const,
  status: {
    in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'] as EventStatus[],
  },
  organization: { status: 'ACTIVE' },
};
export async function accessibleEvent(slug: string, userId?: string, token?: string) {
  const event = await db.event.findFirst({
    where: {
      slug,
      organization: { status: 'ACTIVE' },
      status: {
        in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED'],
      },
    },
    include: {
      organization: { select: { name: true, slug: true, description: true, website: true } },
      venue: true,
      category: true,
      ticketTypes: { where: { visible: true } },
      schedules: { orderBy: { startAt: 'asc' } },
      fields: { where: { active: true }, orderBy: { order: 'asc' } },
    },
  });
  assert(event, 404, 'NOT_FOUND', 'Event not found.');
  if (event.visibility === 'PRIVATE') {
    const { digest } = await import('../../core/security.js');
    const user = userId ? await db.user.findUnique({ where: { id: userId } }) : null;
    const invitation =
      token && user
        ? await db.eventInvitation.findFirst({
            where: {
              organizationId: event.organizationId,
              eventId: event.id,
              tokenHash: digest(token),
              email: user.email,
              status: { in: ['SENT', 'DELIVERED', 'ACCEPTED'] },
              expiresAt: { gt: new Date() },
            },
          })
        : null;
    const registered = user?.emailVerifiedAt
      ? await db.registration.findFirst({
          where: {
            organizationId: event.organizationId,
            eventId: event.id,
            status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'CHECKED_IN'] },
            booking: { status: 'CONFIRMED' },
            OR: [{ booking: { userId: user.id } }, { attendee: { email: user.email } }],
          },
          select: { id: true },
        })
      : null;
    assert(
      invitation || registered,
      404,
      'NOT_FOUND',
      'Event not found or invitation is required.',
    );
  }
  return event;
}
