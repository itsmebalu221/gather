import { z } from 'zod';
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { db } from '../../core/db.js';
import { assert, ok, param, pagination } from '../../core/http.js';
import { publicEventWhere, accessibleEvent } from '../events/service.js';
export const eventCard = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  theme: true,
  startAt: true,
  endAt: true,
  timezone: true,
  status: true,
  visibility: true,
  capacity: true,
  coverImage: true,
  venue: { select: { name: true, city: true, mode: true } },
  category: { select: { name: true, slug: true } },
  organization: { select: { name: true, slug: true } },
  ticketTypes: {
    where: { visible: true },
    select: {
      price: true,
      currency: true,
      quantity: true,
      sold: true,
      reserved: true,
      salesStart: true,
      salesEnd: true,
    },
    orderBy: { price: 'asc' },
  },
} satisfies Prisma.EventSelect;
export const publicRouter = Router();
publicRouter.get('/support', async (_req, res) => {
  const contact = await db.platformSetting.findUnique({ where: { key: 'supportEmail' } });
  ok(res, { email: typeof contact?.value === 'string' ? contact.value : null });
});
publicRouter.get('/plans', async (_req, res) =>
  ok(
    res,
    await db.subscriptionPlan.findMany({
      where: { active: true },
      orderBy: { monthlyPrice: 'asc' },
    }),
  ),
);
publicRouter.get('/categories', async (_req, res) =>
  ok(res, await db.eventCategory.findMany({ orderBy: { name: 'asc' } })),
);
publicRouter.get('/events', async (req, res) => {
  const { skip, limit, page } = pagination(req);
  const text = (key: string) =>
    typeof req.query[key] === 'string' && String(req.query[key]).trim()
      ? String(req.query[key]).trim()
      : undefined;
  const q = z.string().max(200).optional().parse(text('q')),
    category = z.string().max(100).optional().parse(text('category')),
    location = z.string().max(100).optional().parse(text('location')),
    mode = z.enum(['PHYSICAL', 'ONLINE', 'HYBRID']).optional().parse(text('mode')),
    price = z.enum(['free', 'paid']).optional().parse(text('price')),
    maxPrice = z
      .string()
      .regex(/^\d{1,9}(\.\d{1,2})?$/)
      .optional()
      .parse(text('maxPrice'));
  const from = z.union([z.iso.date(), z.iso.datetime()]).optional().parse(text('date')),
    until = z.iso.datetime().optional().parse(text('until'));
  const ticketPrice: Prisma.DecimalFilter = {
    ...(price === 'free' ? { equals: '0' } : price === 'paid' ? { gt: '0' } : {}),
    ...(maxPrice ? { lte: maxPrice } : {}),
  };
  const where: Prisma.EventWhereInput = {
    ...publicEventWhere,
    endAt: { gte: new Date() },
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { venue: { name: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(category ? { category: { slug: category } } : {}),
    ...(location || mode
      ? {
          venue: {
            ...(location ? { city: { contains: location, mode: 'insensitive' } } : {}),
            ...(mode ? { mode } : {}),
          },
        }
      : {}),
    ...(price || maxPrice ? { ticketTypes: { some: { visible: true, price: ticketPrice } } } : {}),
    ...(from || until
      ? {
          startAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(until ? { lt: new Date(until) } : {}),
          },
        }
      : {}),
  };
  const [events, total] = await Promise.all([
    db.event.findMany({
      where,
      select: eventCard,
      orderBy: text('sort') === 'newest' ? { createdAt: 'desc' } : { startAt: 'asc' },
      skip,
      take: limit,
    }),
    db.event.count({ where }),
  ]);
  ok(res, events, { total, page, limit });
});
publicRouter.get('/discovery-feed', async (req, res) => {
  const location = typeof req.query.location === 'string' ? req.query.location.slice(0, 100) : '';
  const where: Prisma.EventWhereInput = {
    ...publicEventWhere,
    endAt: { gte: new Date() },
    ...(location
      ? {
          venue:
            location === 'Online'
              ? { mode: 'ONLINE' }
              : { city: { equals: location, mode: 'insensitive' } },
        }
      : {}),
  };
  const query = (extra: Prisma.EventWhereInput = {}, take = 4) =>
    db.event.findMany({
      where: { AND: [where, extra] },
      select: eventCard,
      take,
      orderBy: { startAt: 'asc' },
    });
  const local = new Date(Date.now() + 19800000),
    day = local.getUTCDay();
  local.setUTCHours(0, 0, 0, 0);
  local.setUTCDate(local.getUTCDate() + (day === 0 ? 0 : 6 - day));
  const weekendStart = new Date(local.getTime() - 19800000),
    weekendEnd = new Date(weekendStart.getTime() + (day === 0 ? 1 : 2) * 86400000);
  const [upcoming, corporate, community, free, weekend, tech, viewed, locations, organizers] =
    await Promise.all([
      query({}, 8),
      query({ category: { slug: { in: ['conferences', 'networking', 'product-launches'] } } }),
      query({ category: { slug: { in: ['community', 'arts-culture', 'college'] } } }),
      query({ ticketTypes: { some: { price: 0, visible: true } } }),
      query({ startAt: { gte: weekendStart, lt: weekendEnd } }),
      query({
        OR: [
          { category: { slug: { in: ['technology', 'tech', 'webinars'] } } },
          { tags: { hasSome: ['technology', 'tech', 'coding'] } },
        ],
      }),
      db.eventView.groupBy({
        by: ['eventId'],
        where: { createdAt: { gte: new Date(Date.now() - 7 * 86400000) }, event: where },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 4,
      }),
      db.eventVenue.groupBy({
        by: ['city'],
        where: { city: { not: '' }, event: { ...publicEventWhere, endAt: { gte: new Date() } } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 12,
      }),
      db.organization.findMany({
        where: { status: 'ACTIVE', events: { some: where } },
        select: { name: true, slug: true, description: true, industry: true, logo: true },
        take: 6,
        orderBy: { name: 'asc' },
      }),
    ]);
  const trending = await db.event.findMany({
    where: { AND: [where, { id: { in: viewed.map((v) => v.eventId) } }] },
    select: eventCard,
  });
  trending.sort(
    (a, b) =>
      viewed.findIndex((v) => v.eventId === a.id) - viewed.findIndex((v) => v.eventId === b.id),
  );
  ok(res, {
    upcoming,
    corporate,
    community,
    free,
    weekend,
    tech,
    trending,
    locations: locations.map((l) => ({ city: l.city, events: l._count.id })),
    organizers,
  });
});
publicRouter.get('/public-index', async (req, res) => {
  const { page } = pagination(req);
  const take = 1000;
  const where = { ...publicEventWhere, endAt: { gte: new Date() } };
  const [count, events] = await Promise.all([
    db.event.count({ where }),
    db.event.findMany({
      where,
      select: { slug: true, updatedAt: true, organization: { select: { slug: true } } },
      orderBy: { id: 'asc' },
      skip: (page - 1) * take,
      take,
    }),
  ]);
  ok(res, events, { total: count, page, limit: take });
});
publicRouter.get('/events/:eventSlug', async (req, res) => {
  const event = await accessibleEvent(
    param(req, 'eventSlug'),
    req.user?.id,
    typeof req.query.invitation === 'string' ? req.query.invitation : undefined,
  );
  const safe = { ...event, venue: event.venue ? { ...event.venue, meetingUrl: undefined } : null };
  ok(res, safe);
});
publicRouter.get('/organizations/:organizationSlug', async (req, res) => {
  const org = await db.organization.findFirst({
    where: { slug: param(req, 'organizationSlug'), status: 'ACTIVE' },
    select: {
      name: true,
      slug: true,
      description: true,
      website: true,
      contactEmail: true,
      industry: true,
      logo: true,
      events: {
        where: { ...publicEventWhere, endAt: { gte: new Date() } },
        select: eventCard,
      },
    },
  });
  assert(org, 404, 'NOT_FOUND', 'Organizer not found.');
  ok(res, org);
});
