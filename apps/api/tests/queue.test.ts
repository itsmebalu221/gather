import { it, expect } from 'vitest';
import { Queue, Worker, QueueEvents } from 'bullmq';
import { db } from '../src/core/db.js';
import { deliverMessage } from '../src/modules/notifications/delivery.js';
import { sealMail } from '../src/core/encryption.js';
it.skipIf(process.env.RUN_REDIS_TESTS !== 'true')(
  'delivers a durable database message through Redis and BullMQ',
  async () => {
    const url = new URL(process.env.REDIS_URL || 'redis://localhost:6379');
    const connection = {
      host: url.hostname,
      port: Number(url.port) || 6379,
      password: url.password || undefined,
    };
    const name = `gather-test-${crypto.randomUUID()}`,
      queue = new Queue(name, { connection }),
      events = new QueueEvents(name, { connection });
    let sent = 0;
    const transport = {
      async sendMail() {
        sent++;
        return { messageId: 'test' };
      },
    };
    const worker = new Worker(name, (job) => deliverMessage(job.data.id, null, transport as any), {
      connection,
    });
    const row = await db.outboxMessage.create({
      data: {
        recipient: 'queue-test@example.com',
        subject: 'Queue verification',
        body: sealMail('Queue test'),
        nextAttemptAt: new Date(Date.now() - 1000),
      },
    });
    try {
      await events.waitUntilReady();
      const job = await queue.add(
        'email',
        { id: row.id },
        { jobId: row.id, removeOnComplete: false },
      );
      await job.waitUntilFinished(events, 10000);
      expect(sent).toBe(1);
      expect(
        (await db.outboxMessage.findUniqueOrThrow({ where: { id: row.id } })).sentAt,
      ).not.toBeNull();
    } finally {
      await worker.close();
      await events.close();
      await queue.obliterate({ force: true });
      await queue.close();
      await db.outboxMessage.delete({ where: { id: row.id } });
      await db.$disconnect();
    }
  },
);
