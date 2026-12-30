import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { audit, permit, PERMISSIONS } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
export const roleRouter = Router({ mergeParams: true });
const roleSchema = z.object({
  name: z.string().min(2).max(60),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});
roleRouter.get('/roles', permit('roles.manage'), async (req, res) =>
  ok(res, {
    roles: await db.role.findMany({
      where: { organizationId: req.tenant!.organizationId },
      include: { permissions: true, _count: { select: { memberships: true } } },
    }),
    permissions: PERMISSIONS,
  }),
);
roleRouter.post('/roles', permit('roles.manage'), async (req, res) => {
  const input = roleSchema.parse(req.body);
  assert(
    input.permissions.every((p) => req.tenant!.permissions.includes(p)),
    403,
    'FORBIDDEN',
    'You cannot grant permissions you do not hold.',
  );
  await feature(req.tenant!.organizationId, 'customRoles');
  ok(
    res,
    await transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          organizationId: req.tenant!.organizationId,
          name: input.name,
          permissions: { create: input.permissions.map((permissionKey) => ({ permissionKey })) },
        },
      });
      await audit(tx, req.tenant!, 'role.created', 'Role', role.id);
      return role;
    }),
  );
});
roleRouter.patch('/roles/:id', permit('roles.manage'), async (req, res) => {
  const input = roleSchema.parse(req.body);
  assert(
    input.permissions.every((p) => req.tenant!.permissions.includes(p)),
    403,
    'FORBIDDEN',
    'You cannot grant permissions you do not hold.',
  );
  await feature(req.tenant!.organizationId, 'customRoles');
  ok(
    res,
    await transaction(async (tx) => {
      const role = await tx.role.findFirst({
        where: {
          id: param(req, 'id'),
          organizationId: req.tenant!.organizationId,
          isSystem: false,
        },
      });
      assert(role, 404, 'NOT_FOUND', 'Custom role not found.');
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      const result = await tx.role.update({
        where: { id: role.id },
        data: {
          name: input.name,
          permissions: { create: input.permissions.map((permissionKey) => ({ permissionKey })) },
        },
      });
      await audit(tx, req.tenant!, 'role.updated', 'Role', role.id);
      return result;
    }),
  );
});
