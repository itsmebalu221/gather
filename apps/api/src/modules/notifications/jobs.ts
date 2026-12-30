import { db, transaction } from '../../core/db.js';
import { config } from '../../core/config.js';
async function* batches<T extends { id: string }>(query: (cursor?: string) => Promise<T[]>) {
  let cursor: string | undefined;
  while (true) {
    const rows = await query(cursor);
    if (!rows.length) return;
    yield rows;
    cursor = rows.at(-1)!.id;
    if (rows.length < 100) return;
  }
}
export async function reminderJobs() {
  const now = new Date();
  const tomorrow = new Date(Date.now() + 86400000);
  for await (const subscriptions of batches((cursor) =>
    db.subscription.findMany({
      where: {
        OR: [
          { status: 'TRIALING', trialEndsAt: { lte: tomorrow } },
          { status: 'ACTIVE', currentPeriodEnd: { lte: tomorrow } },
          { status: 'PAST_DUE' },
        ],
      },
      include: {
        organization: {
          include: {
            memberships: {
              where: { active: true, role: { name: 'Owner' } },
              include: { user: true },
            },
          },
        },
      },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
  )) {
    for (const snapshot of subscriptions)
      await transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Subscription" WHERE id=${snapshot.id} AND "organizationId"=${snapshot.organizationId} FOR UPDATE`;
        const current = await tx.subscription.findUniqueOrThrow({ where: { id: snapshot.id } });
        if (!['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(current.status)) return;
        const s = { ...snapshot, ...current };
        if (
          (s.status === 'ACTIVE' && s.currentPeriodEnd > tomorrow) ||
          (s.status === 'TRIALING' && s.trialEndsAt > tomorrow)
        )
          return;
        const period = s.status === 'TRIALING' ? s.trialEndsAt : s.currentPeriodEnd;
        if (s.status === 'TRIALING' && s.trialEndsAt <= now)
          await tx.subscription.update({ where: { id: s.id }, data: { status: 'EXPIRED' } });
        if (s.status === 'ACTIVE' && s.currentPeriodEnd <= now)
          await tx.subscription.update({
            where: { id: s.id },
            data: s.cancelAtPeriodEnd
              ? { status: 'CANCELLED' }
              : {
                  status: 'PAST_DUE',
                  graceEndsAt: new Date(s.currentPeriodEnd.getTime() + 3 * 86400000),
                },
          });
        if (s.status === 'PAST_DUE' && s.graceEndsAt && s.graceEndsAt <= now)
          await tx.subscription.update({ where: { id: s.id }, data: { status: 'EXPIRED' } });
        for (const m of s.organization.memberships) {
          const dedupeKey = `subscription:${s.id}:${period.toISOString()}:${m.userId}`;
          await tx.outboxMessage.upsert({
            where: { dedupeKey },
            update: {},
            create: {
              organizationId: s.organizationId,
              userId: m.userId,
              dedupeKey,
              recipient: m.user.email,
              subject: 'A little reminder about your Gather workspace',
              body: `Your ${s.status === 'TRIALING' ? 'trial' : 'subscription period'} ends ${period.toISOString()}. Review your plan and renew securely: ${config.WEB_ORIGIN}/org/${s.organization.slug}/subscription`,
            },
          });
        }
      });
  }
  for await (const bookings of batches((cursor) =>
    db.booking.findMany({
      where: {
        status: 'CONFIRMED',
        event: {
          startAt: { gt: now, lte: tomorrow },
          status: { notIn: ['CANCELLED', 'ARCHIVED'] },
        },
      },
      include: { event: true, user: true },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
  )) {
    for (const b of bookings) {
      const dedupeKey = `event-reminder:${b.id}:${b.event.startAt.toISOString()}`;
      await db.outboxMessage.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          organizationId: b.organizationId,
          userId: b.userId,
          dedupeKey,
          recipient: b.user.email,
          subject: `See you soon: ${b.event.title}`,
          body: `Your experience begins ${b.event.startAt.toLocaleString('en-IN', { timeZone: b.event.timezone })} (${b.event.timezone}). Your digital tickets: ${config.WEB_ORIGIN}/app/tickets`,
        },
      });
    }
  }
  for await (const invites of batches((cursor) =>
    db.eventInvitation.findMany({
      where: { status: { in: ['SENT', 'DELIVERED'] }, expiresAt: { gt: now, lte: tomorrow } },
      include: { event: true },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
  )) {
    for (const i of invites) {
      const dedupeKey = `invitation-expiry:${i.id}`;
      await db.outboxMessage.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          organizationId: i.organizationId,
          dedupeKey,
          recipient: i.email,
          subject: `Your invitation to ${i.event.title} expires soon`,
          body: 'Your invitation expires in less than 24 hours. Use the private link in your original invitation email to RSVP.',
        },
      });
    }
  }
  for await (const waitlist of batches((cursor) =>
    db.waitlistEntry.findMany({
      where: { status: 'WAITING', event: { status: 'REGISTRATION_OPEN', endAt: { gt: now } } },
      include: { event: { include: { ticketTypes: true } }, user: true },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }),
  )) {
    for (const w of waitlist)
      if (w.event.ticketTypes.some((t) => t.visible && t.quantity - t.sold - t.reserved > 0))
        await transaction(async (tx) => {
          const changed = await tx.waitlistEntry.updateMany({
            where: { id: w.id, organizationId: w.organizationId, status: 'WAITING' },
            data: { status: 'NOTIFIED' },
          });
          if (!changed.count) return;
          await tx.outboxMessage.create({
            data: {
              organizationId: w.organizationId,
              userId: w.userId,
              dedupeKey: `waitlist:${w.id}`,
              recipient: w.user.email,
              subject: `A place may be waiting: ${w.event.title}`,
              body: `Tickets are available again. Places are first come, first served. Visit ${config.WEB_ORIGIN}/events/${w.event.slug}${w.event.visibility === 'PRIVATE' ? ' using your original invitation link' : ''}.`,
            },
          });
        });
  }
}
