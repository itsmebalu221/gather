import { sealMail } from '../../core/encryption.js';
import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { permit, TenantRepository, audit } from '../../core/tenant.js';
import { digest, opaque } from '../../core/security.js';
import { limit, feature } from '../../core/entitlements.js';
import { config } from '../../core/config.js';
export const invitationRouter = Router({ mergeParams: true });
invitationRouter.get('/', permit('invitation.view'), async (req, res) =>
  ok(
    res,
    await db.eventInvitation.findMany({
      where: { organizationId: req.tenant!.organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        expiresAt: true,
        createdAt: true,
        event: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ),
);
const recipients = z
  .array(
    z.object({
      email: z.email().transform((s) => s.toLowerCase()),
      name: z.string().min(2).max(100),
    }),
  )
  .min(1)
  .max(500);
invitationRouter.post(['/', '/bulk'], permit('invitation.create'), async (req, res) => {
  const input = z
    .object({
      eventId: z.string(),
      recipients,
      expiresAt: z.iso.datetime().optional(),
      draft: z.boolean().default(false),
    })
    .parse(req.body);
  const result = await transaction(async (tx) => {
    const ctx = req.tenant!;
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${ctx.organizationId} FOR UPDATE`;
    const event = await new TenantRepository(ctx, tx).event(input.eventId);
    const count = await tx.eventInvitation.count({ where: { organizationId: ctx.organizationId } });
    await limit(ctx.organizationId, 'invitations', count + input.recipients.length - 1, tx);
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : new Date(Math.min(event.endAt.getTime(), Date.now() + 30 * 86400000));
    assert(
      expiresAt > new Date() && expiresAt <= event.endAt,
      422,
      'EXPIRY',
      'Choose a future expiration.',
    );
    const campaign = await tx.invitationCampaign.create({
      data: { organizationId: ctx.organizationId, name: event.title },
    });
    let sent = 0;
    for (const recipient of input.recipients) {
      const existing = await tx.eventInvitation.findUnique({
        where: {
          organizationId_eventId_email: {
            organizationId: ctx.organizationId,
            eventId: event.id,
            email: recipient.email,
          },
        },
      });
      if (existing) continue;
      const token = opaque();
      const invitation = await tx.eventInvitation.create({
        data: {
          organizationId: ctx.organizationId,
          eventId: event.id,
          campaignId: campaign.id,
          ...recipient,
          tokenHash: digest(token),
          expiresAt,
          status: input.draft ? 'DRAFT' : 'SENT',
        },
      });
      if (!input.draft)
        await tx.outboxMessage.create({
          data: {
            organizationId: ctx.organizationId,
            recipient: recipient.email,
            subject: `You're invited: ${event.title}`,
            payload: { invitationId: invitation.id },
            body: sealMail(
              `Hi ${recipient.name}, sign in with this email to view and RSVP: ${config.WEB_ORIGIN}/events/${event.slug}?invitation=${token}`,
            ),
          },
        });
      sent++;
    }
    await audit(tx, ctx, 'invitations.created', 'InvitationCampaign', campaign.id, { count: sent });
    return {
      sent: input.draft ? 0 : sent,
      drafted: input.draft ? sent : 0,
      skipped: input.recipients.length - sent,
    };
  });
  res.status(201);
  ok(res, result);
});
invitationRouter.post('/:id/send', permit('invitation.create'), async (req, res) => {
  const ctx = req.tenant!;
  await feature(ctx.organizationId, 'invitations');
  ok(
    res,
    await transaction(async (tx) => {
      const invite = await tx.eventInvitation.findFirst({
        where: { id: param(req, 'id'), organizationId: ctx.organizationId },
        include: { event: true },
      });
      assert(invite, 404, 'NOT_FOUND', 'Invitation not found.');
      assert(
        invite.status === 'DRAFT' && invite.expiresAt > new Date(),
        409,
        'INVITATION_CLOSED',
        'Only unexpired drafts can be sent.',
      );
      const token = opaque();
      await tx.eventInvitation.update({
        where: { id: invite.id },
        data: { tokenHash: digest(token), status: 'SENT' },
      });
      await tx.outboxMessage.upsert({
        where: { dedupeKey: `invitation-send:${invite.id}` },
        update: {},
        create: {
          organizationId: ctx.organizationId,
          dedupeKey: `invitation-send:${invite.id}`,
          recipient: invite.email,
          subject: `You're invited: ${invite.event.title}`,
          body: sealMail(
            `Hi ${invite.name}, sign in with this email to RSVP: ${config.WEB_ORIGIN}/events/${invite.event.slug}?invitation=${token}`,
          ),
          payload: { invitationId: invite.id },
        },
      });
      await audit(tx, ctx, 'invitation.sent', 'EventInvitation', invite.id);
      return { sent: true };
    }),
  );
});
invitationRouter.post('/:id/remind', permit('invitation.create'), async (req, res) => {
  const ctx = req.tenant!;
  const invite = await db.eventInvitation.findFirst({
    where: { id: param(req, 'id'), organizationId: ctx.organizationId },
    include: { event: true },
  });
  assert(invite, 404, 'NOT_FOUND', 'Invitation not found.');
  assert(
    ['SENT', 'DELIVERED'].includes(invite.status) && invite.expiresAt > new Date(),
    409,
    'INVITATION_CLOSED',
    'Only pending, unexpired invitations can be reminded.',
  );
  const token = opaque();
  await transaction(async (tx) => {
    await tx.eventInvitation.update({
      where: { id: invite.id },
      data: { tokenHash: digest(token) },
    });
    await tx.outboxMessage.create({
      data: {
        organizationId: ctx.organizationId,
        recipient: invite.email,
        subject: `Reminder: ${invite.event.title}`,
        payload: { invitationId: invite.id },
        body: sealMail(
          `Your invitation: ${config.WEB_ORIGIN}/events/${invite.event.slug}?invitation=${token}`,
        ),
      },
    });
    await audit(tx, ctx, 'invitation.reminded', 'EventInvitation', invite.id);
  });
  ok(res, { sent: true });
});
export const respondSchema = z.object({
  token: z.string().min(30).max(100),
  response: z.enum(['ACCEPTED', 'DECLINED']),
});
export async function respondToInvitation(
  userId: string,
  email: string,
  input: z.infer<typeof respondSchema>,
) {
  return transaction(async (tx) => {
    const invite = await tx.eventInvitation.findUnique({
      where: { tokenHash: digest(input.token) },
      include: { event: { select: { slug: true } } },
    });
    assert(
      invite && invite.email === email && invite.expiresAt > new Date(),
      404,
      'INVALID_INVITATION',
      'Invitation not found or expired.',
    );
    assert(
      ['SENT', 'DELIVERED', 'ACCEPTED', 'DECLINED'].includes(invite.status),
      409,
      'INVITATION_CLOSED',
      'This invitation is no longer available.',
    );
    await tx.eventInvitation.update({ where: { id: invite.id }, data: { status: input.response } });
    await audit(
      tx,
      { organizationId: invite.organizationId, userId },
      `invitation.${input.response.toLowerCase()}`,
      'EventInvitation',
      invite.id,
    );
    return { status: input.response, eventSlug: invite.event.slug };
  });
}
