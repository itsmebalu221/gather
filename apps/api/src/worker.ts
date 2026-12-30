import {
  reconcileReservations,
  reconcilePendingInvoices,
  reconcileRefunds,
} from './modules/payments/reconciliation.js';
import { deliverMessage } from './modules/notifications/delivery.js';
import { Queue, Worker } from 'bullmq';
import { reminderJobs } from './modules/notifications/jobs.js';
import { config } from './core/config.js';
import { db, connectRuntimeDatabase } from './core/db.js';
import { logger } from './core/http.js';
await connectRuntimeDatabase();
const redisUrl = new URL(config.REDIS_URL);
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port) || 6379,
  password: redisUrl.password || undefined,
  ...(redisUrl.protocol === 'rediss:' ? { tls: {} } : {}),
};
const queue = new Queue('gather-notifications', { connection });
const worker = new Worker(
  'gather-notifications',
  async (job) => deliverMessage(job.data.messageId, job.data.organizationId || null),
  { connection, concurrency: 4 },
);
worker.on('failed', (_job, err) => logger.error({ err }, 'Notification job failed'));
async function maintenance() {
  try {
    await reminderJobs();
  } catch (err) {
    logger.error({ err }, 'Reminder scheduling failed');
  }
  const pending = await db.outboxMessage.findMany({
    where: { sentAt: null, failedAt: null, nextAttemptAt: { lte: new Date() } },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const row of pending)
    await queue.add(
      'email',
      { messageId: row.id, organizationId: row.organizationId },
      {
        jobId: `${row.id}-${row.attempts}-${row.nextAttemptAt.getTime()}`,
        attempts: 1,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      },
    );
  for (const job of [reconcileReservations, reconcilePendingInvoices, reconcileRefunds])
    try {
      await job();
    } catch (err) {
      logger.error({ err }, 'Maintenance task failed');
    }
  await db.eventInvitation.updateMany({
    where: { expiresAt: { lt: new Date() }, status: { in: ['SENT', 'DELIVERED'] } },
    data: { status: 'EXPIRED' },
  });
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.authToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
let busy = false;
const tick = async () => {
  if (busy) return;
  busy = true;
  try {
    await maintenance();
    await db.platformSetting.upsert({
      where: { key: 'workerHeartbeat' },
      create: { key: 'workerHeartbeat', value: { at: new Date().toISOString(), status: 'OK' } },
      update: { value: { at: new Date().toISOString(), status: 'OK' } },
    });
  } catch (err) {
    logger.error({ err }, 'Worker maintenance failed');
  } finally {
    busy = false;
  }
};
await tick();
const interval = setInterval(tick, 10000);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    clearInterval(interval);
    await worker.close();
    await queue.close();
    await db.$disconnect();
    process.exit(0);
  });
