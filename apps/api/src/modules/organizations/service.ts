import { z } from 'zod';
import { db, transaction, type Tx } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { rolePermissions, PERMISSIONS, audit } from '../../core/tenant.js';
import { timezone, httpUrl } from '../events/validators.js';
export const organizationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .min(3)
    .max(60)
    .refine(
      (x) =>
        ![
          'admin',
          'app',
          'api',
          'org',
          'events',
          'login',
          'register',
          'pricing',
          'about',
          'contact',
          'new',
          'settings',
          'organizations',
          'onboarding',
          'support',
          'www',
        ].includes(x),
      'This workspace address is reserved.',
    ),
  description: z.string().max(2000).default(''),
  industry: z.string().max(100).default(''),
  contactEmail: z.email(),
  phone: z.string().max(30).optional(),
  address: z.string().max(500).optional(),
  website: z.union([httpUrl, z.literal('')]).optional(),
  country: z.string().length(2).default('IN'),
  timezone: timezone.default('Asia/Kolkata'),
  planId: z.string(),
});
export async function installRoles(tx: Tx, organizationId: string) {
  for (const key of PERMISSIONS)
    await tx.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: key.replaceAll('.', ' ') },
    });
  const roles = [];
  for (const [name, permissions] of Object.entries(rolePermissions))
    roles.push(
      await tx.role.create({
        data: {
          organizationId,
          name,
          isSystem: true,
          permissions: { create: permissions.map((permissionKey) => ({ permissionKey })) },
        },
      }),
    );
  return roles;
}
export async function createOrganization(
  userId: string,
  input: z.infer<typeof organizationSchema>,
) {
  return transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    assert(user.emailVerifiedAt, 403, 'EMAIL_UNVERIFIED', 'Verify your email first.');
    const plan = await tx.subscriptionPlan.findFirst({ where: { id: input.planId, active: true } });
    assert(plan, 422, 'PLAN_NOT_FOUND', 'Choose an available subscription plan.');
    const { planId, ...fields } = input;
    const organization = await tx.organization.create({ data: fields });
    const roles = await installRoles(tx, organization.id);
    await tx.organizationMembership.create({
      data: {
        organizationId: organization.id,
        userId,
        roleId: roles.find((r) => r.name === 'Owner')!.id,
      },
    });
    const trialEndsAt = new Date(Date.now() + 7 * 86400000);
    await tx.subscription.create({
      data: {
        organizationId: organization.id,
        planId,
        status: 'TRIALING',
        trialEndsAt,
        currentPeriodEnd: trialEndsAt,
      },
    });
    await audit(
      tx,
      { organizationId: organization.id, userId },
      'organization.created',
      'Organization',
      organization.id,
    );
    return organization;
  });
}
