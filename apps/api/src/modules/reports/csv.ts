import { Router } from 'express';
import { rangeSchema } from '../analytics/reports.js';
import { db } from '../../core/db.js';
import { assert, param, csv } from '../../core/http.js';
import { audit } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
export const csvRouter = Router({ mergeParams: true });
csvRouter.get('/reports/:type.csv', async (req, res) => {
  const type = param(req, 'type'),
    ctx = req.tenant!;
  assert(
    ['attendees', 'registrations', 'finance', 'attendance', 'cancellations'].includes(type),
    404,
    'NOT_FOUND',
    'Report not found.',
  );
  assert(
    ctx.permissions.includes(type === 'finance' ? 'finance.view' : 'attendee.export'),
    403,
    'FORBIDDEN',
    'Your role cannot export this report.',
  );
  const range = req.query.from || req.query.to ? rangeSchema.parse(req.query) : null;
  await feature(ctx.organizationId, 'exports');
  await audit(db, ctx, 'report.exported', 'Report', type);
  res.type('text/csv').attachment(`${type}.csv`);
  let cursor: string | undefined,
    header = false;
  const cutoff = new Date();
  const createdAt = {
    lte: cutoff,
    ...(range ? { gte: new Date(range.from), lt: new Date(range.to) } : {}),
  };
  while (!res.destroyed) {
    let rows: any[], records: Record<string, unknown>[];
    const paging = {
      take: 500,
      orderBy: { id: 'asc' as const },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    };
    if (type === 'attendees') {
      rows = await db.attendee.findMany({
        where: { organizationId: ctx.organizationId, createdAt },
        ...paging,
      });
      records = rows.map((r) => ({
        name: r.name,
        email: r.email,
        phone: r.phone,
        createdAt: r.createdAt.toISOString(),
      }));
    } else if (type === 'finance') {
      rows = await db.payment.findMany({
        where: { organizationId: ctx.organizationId, createdAt },
        include: { booking: { select: { reference: true, event: { select: { title: true } } } } },
        ...paging,
      });
      records = rows.map((r) => ({
        id: r.id,
        booking: r.booking.reference,
        event: r.booking.event.title,
        amount: r.amount.toFixed(2),
        currency: r.currency,
        status: r.status,
        gatewayFee: r.gatewayFee.toFixed(2),
        settledAt: r.settledAt?.toISOString() || '',
        createdAt: r.createdAt.toISOString(),
      }));
    } else {
      rows = await db.registration.findMany({
        where: {
          organizationId: ctx.organizationId,
          createdAt,
          ...(type === 'attendance'
            ? { status: 'CHECKED_IN' }
            : type === 'cancellations'
              ? { status: { in: ['CANCELLED', 'REFUNDED', 'EXPIRED'] } }
              : {}),
        },
        include: {
          attendee: { select: { name: true, email: true } },
          event: { select: { title: true } },
          booking: { select: { reference: true } },
        },
        ...paging,
      });
      records = rows.map((r) => ({
        name: r.attendee.name,
        email: r.attendee.email,
        event: r.event.title,
        status: r.status,
        booking: r.booking.reference,
        createdAt: r.createdAt.toISOString(),
      }));
    }
    if (!rows.length) {
      if (!header) res.write('No records\r\n');
      break;
    }
    const output = csv(records).split('\r\n');
    if (header) output.shift();
    header = true;
    if (!res.write(output.join('\r\n') + '\r\n'))
      await new Promise<void>((resolve) => {
        const done = () => {
          res.off('drain', done);
          res.off('close', done);
          res.off('error', done);
          resolve();
        };
        res.once('drain', done);
        res.once('close', done);
        res.once('error', done);
      });
    cursor = rows.at(-1).id;
    if (rows.length < 500) break;
  }
  res.end();
});
