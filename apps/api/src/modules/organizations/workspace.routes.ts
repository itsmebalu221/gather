import { Router } from 'express';
import { db, transaction } from '../../core/db.js';
import { ok } from '../../core/http.js';
import { audit, permit } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
import { organizationSchema } from './service.js';
import { workspaceDashboard } from '../analytics/service.js';
export const organizationWorkspaceRouter = Router({ mergeParams: true });
organizationWorkspaceRouter.get('/', async (req, res) => {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: req.tenant!.organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isDemo: true,
      timezone: true,
      logo: true,
    },
  });
  ok(res, { ...org, role: req.tenant!.role, permissions: req.tenant!.permissions });
});
organizationWorkspaceRouter.get('/dashboard', permit('event.view'), async (req, res) =>
  ok(res, await workspaceDashboard(req.tenant!)),
);
organizationWorkspaceRouter.get('/analytics', permit('analytics.view'), async (req, res) => {
  await feature(req.tenant!.organizationId, 'analytics');
  ok(res, await workspaceDashboard(req.tenant!));
});
organizationWorkspaceRouter.get('/settings', permit('settings.manage'), async (req, res) =>
  ok(res, await db.organization.findUnique({ where: { id: req.tenant!.organizationId } })),
);
organizationWorkspaceRouter.patch('/settings', permit('settings.manage'), async (req, res) => {
  const input = organizationSchema.omit({ planId: true, slug: true }).parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      await feature(req.tenant!.organizationId, 'events', tx);
      const org = await tx.organization.update({
        where: { id: req.tenant!.organizationId },
        data: input,
      });
      await audit(tx, req.tenant!, 'organization.updated', 'Organization', org.id);
      return org;
    }),
  );
});
