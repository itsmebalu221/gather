import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param, pagination } from '../../core/http.js';
import { permit, TenantRepository, audit } from '../../core/tenant.js';
import { eventSchema, ticketSchema, slugify } from './validators.js';
import { createEvent, transitionEvent } from './service.js';
import { feature } from '../../core/entitlements.js';
export const eventRouter = Router({ mergeParams: true });
eventRouter.get('/', permit('event.view'), async (req, res) => {
  const { skip, limit, page } = pagination(req);
  const where = {
    organizationId: req.tenant!.organizationId,
    ...(req.query.q
      ? { title: { contains: String(req.query.q), mode: 'insensitive' as const } }
      : {}),
    ...(req.query.status
      ? {
          status: z
            .enum([
              'DRAFT',
              'PUBLISHED',
              'REGISTRATION_OPEN',
              'REGISTRATION_CLOSED',
              'ONGOING',
              'COMPLETED',
              'CANCELLED',
              'ARCHIVED',
            ])
            .parse(req.query.status),
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.event.findMany({
      where,
      include: {
        venue: true,
        ticketTypes: true,
        category: true,
        _count: {
          select: { registrations: { where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } } } },
        },
      },
      orderBy: { startAt: 'asc' },
      skip,
      take: limit,
    }),
    db.event.count({ where }),
  ]);
  ok(res, items, { total, page, limit });
});
eventRouter.post('/', permit('event.create'), async (req, res) => {
  res.status(201);
  ok(res, await createEvent(req.tenant!, eventSchema.parse(req.body)));
});
eventRouter.get('/:id', permit('event.view'), async (req, res) =>
  ok(res, await new TenantRepository(req.tenant!).event(param(req, 'id'))),
);
eventRouter.patch('/:id', permit('event.update'), async (req, res) => {
  const input = eventSchema.parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ctx = req.tenant!,
        id = param(req, 'id');
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${id} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
      const event = await new TenantRepository(ctx, tx).event(id);
      await feature(ctx.organizationId, 'events', tx);
      assert(
        !['CANCELLED', 'ARCHIVED', 'COMPLETED'].includes(event.status),
        409,
        'EVENT_LOCKED',
        'This event can no longer be edited.',
      );
      assert(
        input.capacity >= event.ticketTypes.reduce((n, t) => n + t.quantity, 0),
        422,
        'CAPACITY',
        'Capacity cannot be lower than allocated tickets.',
      );
      const { venue, ticket, fields, schedules, ...base } = input;
      const shift = new Date(input.startAt).getTime() - event.startAt.getTime();
      const nextSessions = schedules.length
        ? schedules.map((s) => ({ ...s, startAt: new Date(s.startAt), endAt: new Date(s.endAt) }))
        : event.schedules.map((s) => ({
            ...s,
            startAt: new Date(s.startAt.getTime() + shift),
            endAt: new Date(s.endAt.getTime() + shift),
          }));
      assert(
        nextSessions.every(
          (s) =>
            s.startAt >= new Date(input.startAt) &&
            s.endAt <= new Date(input.endAt) &&
            s.endAt > s.startAt,
        ),
        422,
        'SCHEDULE_BOUNDS',
        'Existing sessions do not fit inside the new event times. Supply updated sessions with this change.',
      );
      await tx.eventSchedule.deleteMany({
        where: { eventId: id, organizationId: ctx.organizationId },
      });
      for (const s of nextSessions)
        await tx.eventSchedule.create({
          data: {
            organizationId: ctx.organizationId,
            eventId: id,
            title: s.title,
            speaker: s.speaker,
            startAt: s.startAt,
            endAt: s.endAt,
          },
        });
      const updated = await tx.event.update({
        where: { id_organizationId: { id, organizationId: ctx.organizationId } },
        data: {
          ...base,
          categoryId: base.categoryId || null,
          registrationDeadline: base.registrationDeadline || null,
          venue: {
            upsert: { create: venue, update: { ...venue, meetingUrl: venue.meetingUrl || null } },
          },
        },
      });
      await audit(tx, ctx, 'event.updated', 'Event', id);
      return updated;
    }),
  );
});
eventRouter.post('/:id/transition', async (req, res) => {
  const { status } = z
    .object({
      status: z.enum([
        'DRAFT',
        'PUBLISHED',
        'REGISTRATION_OPEN',
        'REGISTRATION_CLOSED',
        'ONGOING',
        'COMPLETED',
        'CANCELLED',
        'ARCHIVED',
      ]),
    })
    .parse(req.body);
  ok(res, await transitionEvent(req.tenant!, param(req, 'id'), status));
});
eventRouter.post('/:id/duplicate', permit('event.create'), async (req, res) => {
  const e = await new TenantRepository(req.tenant!).event(param(req, 'id'));
  const startAt = new Date(Math.max(e.startAt.getTime() + 7 * 86400000, Date.now() + 7 * 86400000));
  const endAt = new Date(startAt.getTime() + e.endAt.getTime() - e.startAt.getTime());
  const input = eventSchema.parse({
    ...e,
    title: `${e.title} (copy)`,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    registrationDeadline: undefined,
    categoryId: e.categoryId || undefined,
    venue: e.venue,
    fields: e.fields,
    schedules: [],
    ticket: e.ticketTypes[0]
      ? {
          ...e.ticketTypes[0],
          price: e.ticketTypes[0].price.toString(),
          salesStart: undefined,
          salesEnd: undefined,
        }
      : undefined,
  });
  ok(res, await createEvent(req.tenant!, input));
});
eventRouter.post('/:id/ticket-types', permit('event.update'), async (req, res) => {
  const input = ticketSchema.parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ctx = req.tenant!,
        id = param(req, 'id');
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${id} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
      const e = await new TenantRepository(ctx, tx).event(id);
      await feature(ctx.organizationId, 'ticketing', tx);
      assert(
        e.ticketTypes.reduce((sum, t) => sum + t.quantity, 0) + input.quantity <= e.capacity,
        422,
        'CAPACITY',
        'Allocated tickets exceed event capacity.',
      );
      const ticket = await tx.ticketType.create({
        data: { ...input, eventId: id, organizationId: ctx.organizationId },
      });
      await audit(tx, ctx, 'ticket_type.created', 'TicketType', ticket.id);
      return ticket;
    }),
  );
});
eventRouter.patch('/:id/ticket-types/:ticketId', permit('event.update'), async (req, res) => {
  const input = ticketSchema.parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ctx = req.tenant!,
        id = param(req, 'id');
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${id} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
      const e = await new TenantRepository(ctx, tx).event(id);
      await feature(ctx.organizationId, 'ticketing', tx);
      const ticket = e.ticketTypes.find((t) => t.id === param(req, 'ticketId'));
      assert(ticket, 404, 'NOT_FOUND', 'Ticket type not found.');
      assert(
        input.quantity >= ticket.sold + ticket.reserved,
        409,
        'CAPACITY',
        'Quantity cannot be lower than sold and reserved tickets.',
      );
      assert(
        e.ticketTypes.filter((t) => t.id !== ticket.id).reduce((s, t) => s + t.quantity, 0) +
          input.quantity <=
          e.capacity,
        422,
        'CAPACITY',
        'Allocated tickets exceed event capacity.',
      );
      const result = await tx.ticketType.update({
        where: { id_organizationId: { id: ticket.id, organizationId: ctx.organizationId } },
        data: input,
      });
      await audit(tx, ctx, 'ticket_type.updated', 'TicketType', ticket.id, {
        oldPrice: ticket.price.toString(),
        newPrice: input.price,
      });
      return result;
    }),
  );
});
eventRouter.post('/:id/schedules', permit('event.update'), async (req, res) => {
  const input = z
    .object({
      title: z.string().min(2).max(150),
      speaker: z.string().max(100).optional(),
      startAt: z.iso.datetime(),
      endAt: z.iso.datetime(),
    })
    .parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const e = await new TenantRepository(req.tenant!, tx).event(param(req, 'id'));
      await feature(req.tenant!.organizationId, 'events', tx);
      assert(
        new Date(input.startAt) >= e.startAt &&
          new Date(input.endAt) <= e.endAt &&
          new Date(input.endAt) > new Date(input.startAt),
        422,
        'SCHEDULE_BOUNDS',
        'Session times must fall within the event schedule.',
      );
      const session = await tx.eventSchedule.create({
        data: { ...input, organizationId: req.tenant!.organizationId, eventId: e.id },
      });
      await audit(tx, req.tenant!, 'event.session_added', 'EventSchedule', session.id);
      return session;
    }),
  );
});
