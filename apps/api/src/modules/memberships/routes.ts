import { sealMail } from '../../core/encryption.js';
import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { audit, permit } from '../../core/tenant.js';
import { digest, opaque } from '../../core/security.js';
import { limit } from '../../core/entitlements.js';
import { config } from '../../core/config.js';
export const membershipRouter = Router({ mergeParams: true });
membershipRouter.get('/team', permit('team.view'), async (req, res) => {
  const [members, invitations, roles] = await Promise.all([
    db.organizationMembership.findMany({
      where: { organizationId: req.tenant!.organizationId, active: true },
      include: { user: { select: { id: true, name: true, email: true } }, role: true },
      orderBy: { createdAt: 'asc' },
    }),
    db.organizationInvitation.findMany({
      where: { organizationId: req.tenant!.organizationId, acceptedAt: null },
      select: {
        id: true,
        email: true,
        expiresAt: true,
        createdAt: true,
        role: { select: { name: true } },
      },
    }),
    db.role.findMany({
      where: { organizationId: req.tenant!.organizationId },
      select: { id: true, name: true },
    }),
  ]);
  ok(res, { members, invitations, roles });
});
membershipRouter.post('/team/invitations', permit('team.invite'), async (req, res) => {
  const input = z
    .object({ email: z.email().transform((s) => s.toLowerCase()), roleId: z.string() })
    .parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ctx = req.tenant!;
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${ctx.organizationId} FOR UPDATE`;
      const count =
        (await tx.organizationMembership.count({
          where: { organizationId: ctx.organizationId, active: true },
        })) +
        (await tx.organizationInvitation.count({
          where: {
            organizationId: ctx.organizationId,
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
        }));
      await limit(ctx.organizationId, 'teamMembers', count, tx);
      const existing = await tx.organizationMembership.findFirst({
        where: { organizationId: ctx.organizationId, active: true, user: { email: input.email } },
      });
      assert(
        !existing,
        409,
        'ALREADY_MEMBER',
        'This person is already a member of your workspace.',
      );
      const pending = await tx.organizationInvitation.findFirst({
        where: {
          organizationId: ctx.organizationId,
          email: input.email,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      assert(
        !pending,
        409,
        'ALREADY_INVITED',
        'A pending invitation already exists for this email.',
      );
      const role = await tx.role.findFirst({
        where: { id: input.roleId, organizationId: ctx.organizationId },
        include: { permissions: true },
      });
      assert(
        role &&
          role.name !== 'Owner' &&
          role.permissions.every((p) => ctx.permissions.includes(p.permissionKey)),
        403,
        'INVALID_ROLE',
        'You cannot assign this role.',
      );
      const token = opaque();
      const invite = await tx.organizationInvitation.create({
        data: {
          organizationId: ctx.organizationId,
          email: input.email,
          roleId: role.id,
          tokenHash: digest(token),
          expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
      await tx.outboxMessage.create({
        data: {
          organizationId: ctx.organizationId,
          recipient: input.email,
          subject: 'You are invited to a Gather workspace',
          body: sealMail(
            `Sign in with ${input.email} and accept your invitation: ${config.WEB_ORIGIN}/app/settings?teamInvitation=${token}`,
          ),
        },
      });
      await audit(tx, ctx, 'team.invited', 'OrganizationInvitation', invite.id);
      return { id: invite.id, email: invite.email, expiresAt: invite.expiresAt };
    }),
  );
});
membershipRouter.patch('/team/:id', permit('team.manage'), async (req, res) => {
  const { roleId } = z.object({ roleId: z.string() }).parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const ctx = req.tenant!;
      const member = await tx.organizationMembership.findFirst({
        where: { id: param(req, 'id'), organizationId: ctx.organizationId },
        include: { role: true },
      });
      const role = await tx.role.findFirst({
        where: { id: roleId, organizationId: ctx.organizationId },
        include: { permissions: true },
      });
      assert(member, 404, 'NOT_FOUND', 'Member not found.');
      assert(
        member.role.name !== 'Owner' &&
          role &&
          role.name !== 'Owner' &&
          role.permissions.every((p) => ctx.permissions.includes(p.permissionKey)),
        403,
        'OWNER_PROTECTED',
        'You cannot assign or change this role.',
      );
      const result = await tx.organizationMembership.update({
        where: { id: member.id },
        data: { roleId },
      });
      await audit(tx, ctx, 'team.role_changed', 'OrganizationMembership', member.id);
      return result;
    }),
  );
});
membershipRouter.delete('/team/:id', permit('team.manage'), async (req, res) => {
  const ctx = req.tenant!;
  ok(
    res,
    await transaction(async (tx) => {
      const member = await tx.organizationMembership.findFirst({
        where: { id: param(req, 'id'), organizationId: ctx.organizationId },
        include: { role: true },
      });
      assert(member, 404, 'NOT_FOUND', 'Member not found.');
      assert(
        member.role.name !== 'Owner',
        403,
        'OWNER_PROTECTED',
        'The workspace owner cannot be removed.',
      );
      await tx.organizationMembership.update({ where: { id: member.id }, data: { active: false } });
      await audit(tx, ctx, 'team.removed', 'OrganizationMembership', member.id);
      return { removed: true };
    }),
  );
});
membershipRouter.delete('/team/invitations/:id', permit('team.invite'), async (req, res) => {
  const ctx = req.tenant!;
  await transaction(async (tx) => {
    const invite = await tx.organizationInvitation.findFirst({
      where: { id: param(req, 'id'), organizationId: ctx.organizationId, acceptedAt: null },
    });
    assert(invite, 404, 'NOT_FOUND', 'Pending invitation not found.');
    await tx.organizationInvitation.update({
      where: { id: invite.id },
      data: { expiresAt: new Date() },
    });
    await audit(tx, ctx, 'team.invitation_revoked', 'OrganizationInvitation', invite.id);
  });
  ok(res, { revoked: true });
});
