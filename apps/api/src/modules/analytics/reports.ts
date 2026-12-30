import { Router } from 'express';
import { z } from 'zod';
import { createHmac } from 'node:crypto';
import { db } from '../../core/db.js';
import { config } from '../../core/config.js';
import { opaque } from '../../core/security.js';
import { ok, param } from '../../core/http.js';
import { permit } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
import { publicEventWhere } from '../events/service.js';
export const rangeSchema = z
  .object({ from: z.iso.datetime(), to: z.iso.datetime() })
  .refine(
    (v) =>
      new Date(v.to) > new Date(v.from) &&
      new Date(v.to).getTime() - new Date(v.from).getTime() <= 732 * 86400000,
    'Choose a range of up to two years.',
  );
export const viewRouter = Router();
viewRouter.post('/events/:eventSlug/view', async (req, res) => {
  if (req.get('dnt') === '1') return ok(res, { recorded: false });
  const event = await db.event.findFirst({
    where: { slug: param(req, 'eventSlug'), ...publicEventWhere },
    select: { id: true, organizationId: true },
  });
  if (!event) return ok(res, { recorded: false });
  const visitor =
    typeof req.cookies.gather_visitor === 'string' &&
    /^[A-Za-z0-9_-]{43}$/.test(req.cookies.gather_visitor)
      ? req.cookies.gather_visitor
      : opaque();
  const day = new Date().toISOString().slice(0, 10);
  const visitorHash = createHmac('sha256', config.SESSION_SECRET)
    .update(`${day}:${visitor}`)
    .digest('hex');
  res.cookie('gather_visitor', visitor, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 86400000,
  });
  await db.eventView.upsert({
    where: { eventId_visitorHash_day: { eventId: event.id, visitorHash, day: new Date(day) } },
    create: {
      organizationId: event.organizationId,
      eventId: event.id,
      visitorHash,
      day: new Date(day),
    },
    update: {},
  });
  ok(res, { recorded: true });
});
export const analyticsRouter = Router({ mergeParams: true });
analyticsRouter.get('/analytics/report', permit('analytics.view'), async (req, res) => {
  await feature(req.tenant!.organizationId, 'analytics');
  const range = rangeSchema.parse(req.query);
  const organizationId = req.tenant!.organizationId,
    from = new Date(range.from),
    to = new Date(range.to);
  const canRegistration = req.tenant!.permissions.includes('registration.view'),
    canFinance = req.tenant!.permissions.includes('finance.view');
  const [views, bookings, registrations, payments, tickets, events] = await Promise.all([
    db.eventView.count({ where: { organizationId, createdAt: { gte: from, lt: to } } }),
    canRegistration
      ? db.booking.groupBy({
          by: ['status'],
          where: { organizationId, createdAt: { gte: from, lt: to } },
          _count: { id: true },
        })
      : [],
    canRegistration
      ? db.registration.groupBy({
          by: ['status'],
          where: { organizationId, createdAt: { gte: from, lt: to } },
          _count: { id: true },
        })
      : [],
    canFinance
      ? db.payment.groupBy({
          by: ['status'],
          where: { organizationId, createdAt: { gte: from, lt: to } },
          _sum: { amount: true },
          _count: { id: true },
        })
      : [],
    canRegistration
      ? db.booking.groupBy({
          by: ['ticketTypeId'],
          where: { organizationId, status: 'CONFIRMED', createdAt: { gte: from, lt: to } },
          _sum: { quantity: true, total: true },
        })
      : [],
    db.event.count({ where: { organizationId, createdAt: { gte: from, lt: to } } }),
  ]);
  const confirmed = bookings
    .filter((b) => b.status === 'CONFIRMED')
    .reduce((s, b) => s + b._count.id, 0);
  const types = await db.ticketType.findMany({
    where: { organizationId, id: { in: tickets.map((t) => t.ticketTypeId) } },
    select: { id: true, name: true, event: { select: { title: true } } },
  });
  ok(res, {
    range,
    views,
    events,
    bookings: canRegistration
      ? bookings.map((b) => ({ status: b.status, count: b._count.id }))
      : null,
    registrations: canRegistration
      ? registrations.map((r) => ({ status: r.status, count: r._count.id }))
      : null,
    payments: canFinance
      ? payments.map((p) => ({
          status: p.status,
          count: p._count.id,
          amount: p._sum.amount?.toString() || '0',
        }))
      : null,
    conversion: canRegistration && views > 0 ? confirmed / views : null,
    conversionDefinition:
      'Confirmed bookings created in the selected period divided by daily unique public event views recorded in that period; group size is excluded.',
    ticketPerformance: tickets.map((t) => ({
      ticket: types.find((v) => v.id === t.ticketTypeId)?.name,
      event: types.find((v) => v.id === t.ticketTypeId)?.event.title,
      quantity: t._sum.quantity,
      revenue: canFinance ? t._sum.total?.toString() : null,
    })),
  });
});
