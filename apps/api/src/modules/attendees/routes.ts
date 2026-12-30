import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../core/db.js';
import { assert, ok, param, pagination } from '../../core/http.js';
import { permit } from '../../core/tenant.js';
import { limit } from '../../core/entitlements.js';
export const attendeeRouter = Router({ mergeParams: true });
attendeeRouter.get('/attendees', permit('attendee.view'), async (req, res) => {
  const { skip, limit: take, page } = pagination(req);
  const where = {
    organizationId: req.tenant!.organizationId,
    ...(req.query.q
      ? {
          OR: [
            { name: { contains: String(req.query.q), mode: 'insensitive' as const } },
            { email: { contains: String(req.query.q), mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.attendee.findMany({
      where,
      include: { _count: { select: { registrations: true } } },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
    db.attendee.count({ where }),
  ]);
  ok(res, rows, { total, page, limit: take });
});
attendeeRouter.patch('/attendees/:id/notes', permit('registration.approve'), async (req, res) => {
  const { notes } = z.object({ notes: z.string().max(5000) }).parse(req.body);
  const attendee = await db.attendee.findFirst({
    where: { id: param(req, 'id'), organizationId: req.tenant!.organizationId },
  });
  assert(attendee, 404, 'NOT_FOUND', 'Attendee not found.');
  ok(
    res,
    await db.attendee.update({
      where: { id_organizationId: { id: attendee.id, organizationId: req.tenant!.organizationId } },
      data: { notes },
    }),
  );
});
