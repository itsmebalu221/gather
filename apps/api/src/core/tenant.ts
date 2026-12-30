import type { Request, Response, NextFunction } from 'express';
import { db, type Tx } from './db.js';
import { assert, param } from './http.js';
import type { TenantContext } from './security.js';
export const PERMISSIONS = [
  'event.view',
  'event.create',
  'event.update',
  'event.publish',
  'event.cancel',
  'registration.view',
  'registration.approve',
  'attendee.view',
  'attendee.export',
  'ticket.checkin',
  'invitation.view',
  'invitation.create',
  'finance.view',
  'finance.refund',
  'team.view',
  'team.invite',
  'team.manage',
  'subscription.manage',
  'analytics.view',
  'settings.manage',
  'roles.manage',
] as const;
export const rolePermissions: Record<string, readonly string[]> = {
  Owner: PERMISSIONS,
  Admin: PERMISSIONS.filter((p) => !['subscription.manage', 'roles.manage'].includes(p)),
  'Finance Manager': ['event.view', 'finance.view', 'finance.refund', 'analytics.view'],
  'Registration Manager': [
    'event.view',
    'registration.view',
    'registration.approve',
    'attendee.view',
    'attendee.export',
    'ticket.checkin',
  ],
  'Invitation Manager': ['event.view', 'invitation.view', 'invitation.create'],
};
export async function tenantMiddleware(req: Request, _res: Response, next: NextFunction) {
  assert(req.user, 401, 'UNAUTHENTICATED', 'Sign in to continue.');
  const membership = await db.organizationMembership.findFirst({
    where: {
      userId: req.user.id,
      active: true,
      organization: { slug: param(req, 'slug'), status: 'ACTIVE' },
    },
    include: { organization: true, role: { include: { permissions: true } } },
  });
  assert(membership, 404, 'WORKSPACE_NOT_FOUND', 'Workspace not found or access is unavailable.');
  req.tenant = {
    organizationId: membership.organizationId,
    slug: membership.organization.slug,
    userId: req.user.id,
    role: membership.role.name,
    permissions: membership.role.permissions.map((p) => p.permissionKey),
  };
  next();
}
export function permit(permission: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    assert(
      req.tenant?.permissions.includes(permission),
      403,
      'FORBIDDEN',
      'Your role does not allow this action.',
    );
    next();
  };
}
export function authorize(ctx: TenantContext, permission: string) {
  assert(
    ctx.permissions.includes(permission),
    403,
    'FORBIDDEN',
    'Your role does not allow this action.',
  );
}
export class TenantRepository {
  constructor(
    readonly ctx: TenantContext,
    readonly client: Tx = db,
  ) {}
  scope<T extends Record<string, unknown>>(where: T) {
    return { ...where, organizationId: this.ctx.organizationId };
  }
  async event(id: string) {
    const row = await this.client.event.findFirst({
      where: this.scope({ id }),
      include: { venue: true, ticketTypes: true, schedules: true, fields: true, category: true },
    });
    assert(row, 404, 'NOT_FOUND', 'Event not found.');
    return row;
  }
  async booking(id: string) {
    const row = await this.client.booking.findFirst({
      where: this.scope({ id }),
      include: { event: true, ticketType: true },
    });
    assert(row, 404, 'NOT_FOUND', 'Booking not found.');
    return row;
  }
  async payment(id: string) {
    const row = await this.client.payment.findFirst({
      where: this.scope({ id }),
      include: { booking: true, refunds: true },
    });
    assert(row, 404, 'NOT_FOUND', 'Payment not found.');
    return row;
  }
}
export async function audit(
  tx: Tx,
  ctx: Pick<TenantContext, 'organizationId' | 'userId'>,
  action: string,
  entity: string,
  entityId: string,
  metadata: Record<string, string | number | boolean> = {},
) {
  return tx.activityLog.create({
    data: {
      organizationId: ctx.organizationId,
      actorId: ctx.userId,
      action,
      entity,
      entityId,
      metadata,
    },
  });
}
