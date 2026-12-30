import { Router } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { digest, publicUser } from '../../core/security.js';
import { limit } from '../../core/entitlements.js';
import { releaseBooking } from '../bookings/service.js';
export const meRouter = Router();
meRouter.get('/', async (req, res) => ok(res, publicUser(req.user!)));
meRouter.patch('/', async (req, res) => {
  const input = z
    .object({
      name: z.string().trim().min(2).max(100),
      phone: z
        .string()
        .regex(/^\+?[0-9]{10,15}$/, 'Enter a valid phone number.')
        .nullable()
        .optional(),
    })
    .parse(req.body);
  ok(res, publicUser(await db.user.update({ where: { id: req.user!.id }, data: input })));
});
meRouter.get('/sessions', async (req, res) => {
  const sessions = await db.session.findMany({
    where: { userId: req.user!.id, expiresAt: { gt: new Date() } },
    select: { id: true, createdAt: true, expiresAt: true, userAgent: true },
  });
  ok(
    res,
    sessions.map((s) => ({ ...s, current: s.id === req.sessionId })),
  );
});
meRouter.delete('/sessions/:id', async (req, res) => {
  await db.session.deleteMany({ where: { id: param(req, 'id'), userId: req.user!.id } });
  ok(res, { revoked: true });
});
meRouter.get('/bookings', async (req, res) =>
  ok(
    res,
    await db.booking.findMany({
      where: { userId: req.user!.id },
      include: {
        event: {
          include: { venue: true, organization: { select: { slug: true, contactEmail: true } } },
        },
        ticketType: true,
        registrations: {
          include: {
            attendee: { select: { id: true, name: true, email: true, phone: true } },
            ticket: true,
          },
        },
        payments: {
          select: { id: true, status: true, amount: true, currency: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ),
);
meRouter.post('/bookings/:id/cancel', async (req, res) =>
  ok(res, await releaseBooking(param(req, 'id'), req.user!.id)),
);
meRouter.get('/tickets', async (req, res) => {
  res.set('Cache-Control','private, no-store');
  const tickets = await db.ticket.findMany({
    where: {
      registration: {
        OR: [
          { booking: { userId: req.user!.id } },
          ...(req.user!.emailVerifiedAt ? [{ attendee: { email: req.user!.email } }] : []),
        ],
      },
    },
    include: {
      registration: {
        include: {
          attendee: { select: { id: true, name: true, email: true, phone: true } },
          event: {
            include: { venue: true, category:{select:{name:true,slug:true}}, organization: { select: { slug: true, contactEmail: true } } },
          },
          booking: { include: { ticketType: true } },
        },
      },
      checkIn: { select: { createdAt: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  ok(
    res,
    await Promise.all(
      tickets.map(async (t) => ({
        ...t,
        qrCode: await QRCode.toDataURL(t.reference, { width: 360, margin: 4 }),
      })),
    ),
  );
});
meRouter.get('/tickets/:id/pdf', async (req, res) => {
  const ticket = await db.ticket.findFirst({
    where: {
      id: param(req, 'id'),
      registration: {
        OR: [
          { booking: { userId: req.user!.id } },
          ...(req.user!.emailVerifiedAt ? [{ attendee: { email: req.user!.email } }] : []),
        ],
      },
    },
    include: {
      registration: {
        include: {
          attendee: { select: { id: true, name: true, email: true, phone: true } },
          event: {
            include: { venue: true, organization: { select: { slug: true, contactEmail: true } } },
          },
          booking: { include: { ticketType: true } },
        },
      },
    },
  });
  assert(ticket, 404, 'NOT_FOUND', 'Ticket not found.');
  const r = ticket.registration;
  const pdf = new PDFDocument({ size: 'A5', margin: 36 });
  res.type('application/pdf').attachment(`${r.booking.reference}.pdf`);
  pdf.pipe(res);
  pdf.fontSize(28).fillColor('#234b3c').text('gather.');
  pdf.moveDown().fontSize(20).fillColor('#18231e').text(r.event.title);
  pdf
    .moveDown()
    .fontSize(11)
    .text(r.event.startAt.toLocaleString('en-IN', { timeZone: r.event.timezone }))
    .text(r.event.venue?.name || 'Online event')
    .moveDown()
    .text(`Attendee: ${r.attendee.name}`)
    .text(`Ticket: ${r.booking.ticketType.name}`)
    .text(`Booking: ${r.booking.reference}`)
    .text(`Status: ${ticket.status}`)
    .moveDown();
  pdf.image(await QRCode.toBuffer(ticket.reference, { width: 180, margin: 1 }), { width: 150 });
  pdf.moveDown().fontSize(9).text('Present this code at the entrance. Valid for one check-in.');
  pdf.end();
});
meRouter.get('/payments', async (req, res) =>
  ok(
    res,
    await db.payment.findMany({
      where: { booking: { userId: req.user!.id } },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        createdAt: true,
        refunds: { select: { amount: true, status: true } },
        booking: { select: { reference: true, event: { select: { title: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ),
);
meRouter.get('/notifications', async (req, res) =>
  ok(
    res,
    await db.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ),
);
meRouter.post('/notifications/:id/read', async (req, res) => {
  await db.notification.updateMany({
    where: { id: param(req, 'id'), userId: req.user!.id },
    data: { readAt: new Date() },
  });
  ok(res, { read: true });
});
meRouter.post('/team-invitations/accept', async (req, res) => {
  const { token } = z.object({ token: z.string().min(30).max(100) }).parse(req.body);
  assert(req.user!.emailVerifiedAt, 403, 'EMAIL_UNVERIFIED', 'Verify your email first.');
  const result = await transaction(async (tx) => {
    const invite = await tx.organizationInvitation.findUnique({
      where: { tokenHash: digest(token) },
      include: { organization: true },
    });
    assert(
      invite &&
        invite.organization.status === 'ACTIVE' &&
        invite.email === req.user!.email &&
        invite.expiresAt > new Date() &&
        !invite.acceptedAt,
      404,
      'INVALID_INVITATION',
      'Invitation not found or expired.',
    );
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${invite.organizationId} FOR UPDATE`;
    await limit(
      invite.organizationId,
      'teamMembers',
      await tx.organizationMembership.count({
        where: { organizationId: invite.organizationId, active: true },
      }),
      tx,
    );
    const existing = await tx.organizationMembership.findUnique({
      where: {
        organizationId_userId: { organizationId: invite.organizationId, userId: req.user!.id },
      },
      include: { role: true },
    });
    assert(
      existing?.role.name !== 'Owner',
      409,
      'OWNER_PROTECTED',
      'An invitation cannot change the workspace owner.',
    );
    await tx.organizationMembership.upsert({
      where: {
        organizationId_userId: { organizationId: invite.organizationId, userId: req.user!.id },
      },
      update: { active: true, roleId: invite.roleId },
      create: {
        organizationId: invite.organizationId,
        userId: req.user!.id,
        roleId: invite.roleId,
      },
    });
    await tx.organizationInvitation.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
    return { slug: invite.organization.slug };
  });
  ok(res, result);
});
