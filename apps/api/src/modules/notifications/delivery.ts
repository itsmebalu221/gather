import { openMail } from '../../core/encryption.js';
import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../../core/db.js';
import { config } from '../../core/config.js';
import { ticketPdf } from '../tickets/pdf.js';
export const mailTransport = config.SMTP_HOST
  ? nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      requireTLS: config.NODE_ENV === 'production',
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
      connectionTimeout: 10000,
      socketTimeout: 20000,
      disableFileAccess: true,
      disableUrlAccess: true,
    })
  : null;
export async function deliverMessage(
  id: string,
  organizationId: string | null,
  transportOverride = mailTransport,
) {
  const claimed = await db.outboxMessage.updateMany({
    where: {
      id,
      organizationId,
      sentAt: null,
      failedAt: null,
      nextAttemptAt: { lte: new Date() },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
    },
    data: { lockedUntil: new Date(Date.now() + 120000), attempts: { increment: 1 } },
  });
  if (!claimed.count) return;
  const row = await db.outboxMessage.findFirstOrThrow({ where: { id, organizationId } });
  try {
    const payload = row.payload as {
      bookingId?: string;
      registrationId?: string;
      invitationId?: string;
    };
    const attachments: { filename: string; content: Buffer }[] = [];
    if ((payload.bookingId || payload.registrationId) && organizationId) {
      const tickets = await db.ticket.findMany({
        where: {
          organizationId,
          status: 'VALID',
          registration: {
            ...(payload.bookingId ? { bookingId: payload.bookingId } : {}),
            ...(payload.registrationId ? { id: payload.registrationId } : {}),
          },
        },
        include: {
          registration: {
            include: {
              attendee: { select: { name: true } },
              event: { include: { venue: true } },
              booking: { include: { ticketType: true } },
            },
          },
        },
      });
      for (const t of tickets)
        attachments.push({ filename: `ticket-${t.id}.pdf`, content: await ticketPdf(t) });
    }
    if (transportOverride)
      await transportOverride.sendMail({
        from: config.MAIL_FROM,
        to: { address: row.recipient, name: '' },
        subject: row.subject,
        text: openMail(row.body),
        messageId: `<${row.id}@gather.notifications>`,
        attachments,
      });
    else {
      if (config.NODE_ENV === 'production') throw new Error('SMTP is required');
      const directory = path.resolve(config.DEV_MAIL_DIR);
      await mkdir(directory, { recursive: true });
      await writeFile(
        path.join(directory, `${row.id}.txt`),
        `To: ${row.recipient}\nSubject: ${row.subject}\n\n${openMail(row.body)}`,
        { mode: 0o600 },
      );
      for (const a of attachments)
        await writeFile(path.join(directory, `${row.id}-${a.filename}`), a.content, {
          mode: 0o600,
        });
    }
    await db.outboxMessage.update({
      where: { id },
      data: { sentAt: new Date(), lockedUntil: null, lastError: null },
    });
    if (payload.invitationId && organizationId)
      await db.eventInvitation.updateMany({
        where: { id: payload.invitationId, organizationId, status: 'SENT' },
        data: { status: 'DELIVERED' },
      });
  } catch (error) {
    await db.outboxMessage.update({
      where: { id },
      data: {
        lockedUntil: null,
        lastError: 'Delivery failed; inspect the mail provider and worker logs.',
        nextAttemptAt: new Date(
          Date.now() + Math.min(3600000, 5000 * 2 ** Math.min(row.attempts, 10)),
        ),
        failedAt: row.attempts >= 6 ? new Date() : null,
      },
    });
    throw error;
  }
}
