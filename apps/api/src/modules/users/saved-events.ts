import { Router } from 'express';
import { db } from '../../core/db.js';
import { assert, ok, param, pagination } from '../../core/http.js';
import { publicEventWhere } from '../events/service.js';
import { eventCard } from '../public/routes.js';
export const savedEventsRouter = Router();
savedEventsRouter.get('/saved-events', async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const where = { userId: req.user!.id, event: publicEventWhere };
  const [items, total] = await Promise.all([
    db.savedEvent.findMany({
      where,
      include: { event: { select: eventCard } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    db.savedEvent.count({ where }),
  ]);
  ok(
    res,
    items.map((v) => v.event),
    { total, page, limit },
  );
});
savedEventsRouter.get('/saved-event-ids', async (req, res) =>
  ok(
    res,
    (
      await db.savedEvent.findMany({ where: { userId: req.user!.id }, select: { eventId: true } })
    ).map((v) => v.eventId),
  ),
);
savedEventsRouter.put('/saved-events/:eventId', async (req, res) => {
  const event = await db.event.findFirst({
    where: { id: param(req, 'eventId'), ...publicEventWhere },
    select: { id: true, organizationId: true },
  });
  assert(event, 404, 'NOT_FOUND', 'This event is no longer available.');
  await db.savedEvent.upsert({
    where: { userId_eventId: { userId: req.user!.id, eventId: event.id } },
    create: { userId: req.user!.id, eventId: event.id, organizationId: event.organizationId },
    update: {},
  });
  ok(res, { saved: true });
});
savedEventsRouter.delete('/saved-events/:eventId', async (req, res) => {
  await db.savedEvent.deleteMany({
    where: { userId: req.user!.id, eventId: param(req, 'eventId') },
  });
  ok(res, { saved: false });
});
