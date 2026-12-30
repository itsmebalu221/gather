import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { ok, param, assert } from '../../core/http.js';
import { billingProfileSchema } from '../billing/service.js';
export const operationsRouter = Router();
operationsRouter.get('/operations', async (_req, res) => {
  const [pending, failed, sent, heartbeat, messages] = await Promise.all([
    db.outboxMessage.count({ where: { sentAt: null, failedAt: null } }),
    db.outboxMessage.count({ where: { failedAt: { not: null } } }),
    db.outboxMessage.count({ where: { sentAt: { not: null } } }),
    db.platformSetting.findUnique({ where: { key: 'workerHeartbeat' } }),
    db.outboxMessage.findMany({
      where: { sentAt: null },
      select: {
        id: true,
        organizationId: true,
        recipient: true,
        subject: true,
        attempts: true,
        failedAt: true,
        nextAttemptAt: true,
        lastError: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    }),
  ]);
  ok(res, { pending, failed, sent, heartbeat: heartbeat?.value || null, messages });
});
operationsRouter.post('/operations/messages/:id/retry', async (req, res) => {
  ok(
    res,
    await transaction(async (tx) => {
      const message = await tx.outboxMessage.findUnique({ where: { id: param(req, 'id') } });
      assert(message && !message.sentAt, 404, 'NOT_FOUND', 'Unsent notification not found.');
      assert(
        !message.lockedUntil || message.lockedUntil < new Date(),
        409,
        'DELIVERY_IN_PROGRESS',
        'This message is currently being delivered. Wait for its lease to expire.',
      );
      await tx.outboxMessage.update({
        where: { id: message.id },
        data: {
          failedAt: null,
          attempts: 0,
          lockedUntil: null,
          nextAttemptAt: new Date(),
          lastError: null,
        },
      });
      await tx.activityLog.create({
        data: {
          actorId: req.user!.id,
          organizationId: message.organizationId,
          action: 'admin.notification_retry',
          entity: 'OutboxMessage',
          entityId: message.id,
        },
      });
      return { queued: true };
    }),
  );
});
operationsRouter.get('/billing-profile', async (_req, res) =>
  ok(
    res,
    billingProfileSchema.parse(
      (await db.platformSetting.findUnique({ where: { key: 'billingProfile' } }))?.value || {},
    ),
  ),
);
operationsRouter.put('/billing-profile', async (req, res) => {
  const value = billingProfileSchema.parse(req.body);
  await transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: 'billingProfile' },
      create: { key: 'billingProfile', value },
      update: { value },
    });
    await tx.activityLog.create({
      data: {
        actorId: req.user!.id,
        action: 'admin.billing_profile_updated',
        entity: 'PlatformSetting',
        entityId: 'billingProfile',
      },
    });
  });
  ok(res, value);
});
