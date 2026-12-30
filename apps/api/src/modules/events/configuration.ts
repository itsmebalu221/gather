import { Router } from 'express';
import { z } from 'zod';
import { transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { permit, TenantRepository, audit } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
import { questionSchema, sessionSchema } from './validators.js';
export const eventConfigurationRouter = Router({ mergeParams: true });
eventConfigurationRouter.put('/:id/questions', permit('event.update'), async (req, res) => {
  const { questions } = z.object({ questions: z.array(questionSchema).max(20) }).parse(req.body);
  const ctx = req.tenant!,
    eventId = param(req, 'id');
  ok(
    res,
    await transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
      const event = await new TenantRepository(ctx, tx).event(eventId);
      await feature(ctx.organizationId, 'events', tx);
      assert(
        !['CANCELLED', 'ARCHIVED', 'COMPLETED'].includes(event.status),
        409,
        'EVENT_LOCKED',
        'This event can no longer be edited.',
      );
      const ids = questions.flatMap((q) => (q.id ? [q.id] : []));
      assert(
        new Set(ids).size === ids.length &&
          ids.every((id) => event.fields.some((f) => f.id === id)),
        422,
        'INVALID_QUESTION',
        'A question does not belong to this event.',
      );
      await tx.registrationField.updateMany({
        where: { eventId, organizationId: ctx.organizationId },
        data: { active: false },
      });
      for (const [order, q] of questions.entries()) {
        const { id, ...data } = q;
        if (id) {
          const old = event.fields.find((f) => f.id === id)!;
          if (old.type !== data.type)
            assert(
              (await tx.registrationAnswer.count({
                where: { fieldId: id, organizationId: ctx.organizationId },
              })) === 0,
              409,
              'QUESTION_IN_USE',
              'The type of a question with existing answers cannot change.',
            );
          await tx.registrationField.update({
            where: { id_organizationId: { id, organizationId: ctx.organizationId } },
            data: { ...data, active: true, order },
          });
        } else
          await tx.registrationField.create({
            data: { ...data, organizationId: ctx.organizationId, eventId, order },
          });
      }
      await audit(tx, ctx, 'event.questions_updated', 'Event', eventId);
      return tx.registrationField.findMany({
        where: { organizationId: ctx.organizationId, eventId, active: true },
        orderBy: { order: 'asc' },
      });
    }),
  );
});
eventConfigurationRouter.put('/:id/schedule', permit('event.update'), async (req, res) => {
  const { sessions } = z.object({ sessions: z.array(sessionSchema).max(100) }).parse(req.body);
  const ctx = req.tenant!,
    eventId = param(req, 'id');
  ok(
    res,
    await transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} AND "organizationId"=${ctx.organizationId} FOR UPDATE`;
      const event = await new TenantRepository(ctx, tx).event(eventId);
      await feature(ctx.organizationId, 'events', tx);
      assert(
        !['CANCELLED', 'ARCHIVED', 'COMPLETED'].includes(event.status),
        409,
        'EVENT_LOCKED',
        'This event can no longer be edited.',
      );
      assert(
        sessions.every(
          (s) =>
            new Date(s.startAt) >= event.startAt &&
            new Date(s.endAt) <= event.endAt &&
            new Date(s.endAt) > new Date(s.startAt),
        ),
        422,
        'SCHEDULE_BOUNDS',
        'All sessions must fall within the event.',
      );
      await tx.eventSchedule.deleteMany({ where: { eventId, organizationId: ctx.organizationId } });
      await tx.eventSchedule.createMany({
        data: sessions.map((s) => ({ ...s, eventId, organizationId: ctx.organizationId })),
      });
      await audit(tx, ctx, 'event.schedule_updated', 'Event', eventId);
      return tx.eventSchedule.findMany({
        where: { eventId, organizationId: ctx.organizationId },
        orderBy: { startAt: 'asc' },
      });
    }),
  );
});
