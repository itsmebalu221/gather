import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, transaction } from '../../core/db.js';
import { ok, param, pagination } from '../../core/http.js';
import { money } from '../events/validators.js';
export const adminRouter = Router();
adminRouter.get('/dashboard', async (_req, res) => {
  const [
    organizations,
    activeOrganizations,
    trialOrganizations,
    expiredSubscriptions,
    users,
    revenue,
    recent,
  ] = await Promise.all([
    db.organization.count(),
    db.organization.count({ where: { status: 'ACTIVE' } }),
    db.subscription.count({ where: { status: 'TRIALING', trialEndsAt: { gt: new Date() } } }),
    db.subscription.count({ where: { currentPeriodEnd: { lte: new Date() } } }),
    db.user.count(),
    db.subscriptionInvoice.aggregate({ where: { status: 'SUCCESS' }, _sum: { amount: true } }),
    db.organization.findMany({
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { memberships: true, events: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);
  ok(res, {
    stats: {
      organizations,
      activeOrganizations,
      trialOrganizations,
      expiredSubscriptions,
      users,
      revenue: revenue._sum.amount?.toString() || '0',
    },
    recent,
  });
});
adminRouter.get('/organizations', async (req, res) => {
  const { skip, limit, page } = pagination(req);
  const [items, total] = await Promise.all([
    db.organization.findMany({
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { memberships: true, events: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    db.organization.count(),
  ]);
  ok(res, items, { total, page, limit });
});
adminRouter.patch('/organizations/:id', async (req, res) => {
  const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) }).parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const row = await tx.organization.update({
        where: { id: param(req, 'id') },
        data: { status },
      });
      await tx.activityLog.create({
        data: {
          actorId: req.user!.id,
          action: 'admin.organization_status_changed',
          entity: 'Organization',
          entityId: row.id,
          metadata: { status },
        },
      });
      return row;
    }),
  );
});
adminRouter.get('/users', async (req, res) => {
  const { skip, limit, page } = pagination(req);
  ok(
    res,
    await db.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        isSuperAdmin: true,
        emailVerifiedAt: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    { total: await db.user.count(), page, limit },
  );
});
adminRouter.patch('/users/:id', async (req, res) => {
  const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) }).parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: param(req, 'id'), isSuperAdmin: false },
        data: { status },
        select: { id: true, name: true, status: true },
      });
      if (status === 'SUSPENDED') await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.activityLog.create({
        data: {
          actorId: req.user!.id,
          action: 'admin.user_status_changed',
          entity: 'User',
          entityId: user.id,
          metadata: { status },
        },
      });
      return user;
    }),
  );
});
adminRouter.get('/subscriptions', async (_req, res) =>
  ok(
    res,
    await db.subscription.findMany({
      include: { plan: true, organization: { select: { name: true, slug: true } } },
      take: 100,
      orderBy: { createdAt: 'desc' },
    }),
  ),
);
adminRouter.get('/plans', async (_req, res) =>
  ok(res, await db.subscriptionPlan.findMany({ orderBy: { monthlyPrice: 'asc' } })),
);
adminRouter.patch('/plans/:id', async (req, res) => {
  const input = z
    .object({
      monthlyPrice: money,
      yearlyPrice: money,
      active: z.boolean(),
      entitlements: z.object({
        events: z.number().int().positive(),
        teamMembers: z.number().int().positive(),
        registrations: z.number().int().positive(),
        invitations: z.number().int().nonnegative(),
        analytics: z.boolean(),
        exports: z.boolean(),
        customRoles: z.boolean(),
        branding: z.boolean(),
        ticketing: z.boolean(),
      }),
    })
    .parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      const plan = await tx.subscriptionPlan.update({
        where: { id: param(req, 'id') },
        data: input,
      });
      await tx.activityLog.create({
        data: {
          actorId: req.user!.id,
          action: 'admin.plan_updated',
          entity: 'SubscriptionPlan',
          entityId: plan.id,
        },
      });
      return plan;
    }),
  );
});
adminRouter.get('/revenue', async (_req, res) => {
  const invoices = await db.subscriptionInvoice.findMany({
    include: { subscription: { include: { organization: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  ok(res, {
    total: invoices
      .filter((i) => i.status === 'SUCCESS')
      .reduce((s, i) => s.add(i.amount), new Prisma.Decimal(0))
      .toString(),
    invoices,
    scope: 'Most recent 500 subscription invoices',
  });
});
adminRouter.get('/transactions', async (_req, res) =>
  ok(
    res,
    await db.payment.findMany({
      select: {
        id: true,
        organizationId: true,
        amount: true,
        currency: true,
        status: true,
        gatewayOrderId: true,
        createdAt: true,
        booking: {
          select: {
            reference: true,
            event: { select: { title: true } },
            user: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ),
);
adminRouter.get('/audit-logs', async (req, res) => {
  const { skip, limit, page } = pagination(req);
  ok(
    res,
    await db.activityLog.findMany({
      include: { organization: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    { total: await db.activityLog.count(), page, limit },
  );
});
adminRouter.get('/settings', async (_req, res) => ok(res, await db.platformSetting.findMany()));
adminRouter.patch('/settings', async (req, res) => {
  const input = z.object({ supportEmail: z.email(), maintenanceMode: z.boolean() }).parse(req.body);
  await transaction(async (tx) => {
    for (const [key, value] of Object.entries(input))
      await tx.platformSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    await tx.activityLog.create({
      data: {
        actorId: req.user!.id,
        action: 'admin.settings_updated',
        entity: 'PlatformSetting',
        entityId: 'platform',
      },
    });
  });
  ok(res, input);
});
