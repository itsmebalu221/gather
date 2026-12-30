import { openMail } from '../apps/api/src/core/encryption.js';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
if (process.env.NODE_ENV === 'production')
  throw new Error('Local mail export is disabled in production.');
const db = new PrismaClient();
try {
  const dir = path.resolve('.local/mail');
  await mkdir(dir, { recursive: true });
  const messages = await db.outboxMessage.findMany({
    where: { sentAt: null },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const row of messages)
    await writeFile(
      path.join(dir, `${row.id}.txt`),
      `To: ${row.recipient}\nSubject: ${row.subject}\n\n${openMail(row.body)}`,
      { mode: 0o600 },
    );
  console.log(
    `${messages.length} pending development emails copied to .local/mail. No real email was sent.`,
  );
} finally {
  await db.$disconnect();
}
