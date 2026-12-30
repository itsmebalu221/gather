import 'dotenv/config';
import { seedDemoEvents } from './demo-events.js';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { installRoles } from '../apps/api/src/modules/organizations/service.js';
const db = new PrismaClient();
if (process.env.NODE_ENV === 'production' && process.env.SEED_DEMO === 'true')
  throw new Error(
    'Demo seeding is disabled in production. Provision production accounts separately.',
  );
const definitions = [
  {
    name: 'Starter',
    monthlyPrice: '999',
    yearlyPrice: '9990',
    entitlements: {
      events: 5,
      teamMembers: 3,
      registrations: 1000,
      invitations: 250,
      analytics: false,
      exports: true,
      customRoles: false,
      branding: false,
      ticketing: true,
    },
  },
  {
    name: 'Professional',
    monthlyPrice: '2499',
    yearlyPrice: '24990',
    entitlements: {
      events: 50,
      teamMembers: 15,
      registrations: 15000,
      invitations: 5000,
      analytics: true,
      exports: true,
      customRoles: true,
      branding: true,
      ticketing: true,
    },
  },
  {
    name: 'Enterprise',
    monthlyPrice: '7999',
    yearlyPrice: '79990',
    entitlements: {
      events: 1000,
      teamMembers: 100,
      registrations: 100000,
      invitations: 50000,
      analytics: true,
      exports: true,
      customRoles: true,
      branding: true,
      ticketing: true,
    },
  },
];
for (const p of definitions)
  await db.subscriptionPlan.upsert({ where: { name: p.name }, create: p, update: {} });
for (const name of [
  'Conferences',
  'Workshops',
  'Networking',
  'Arts & Culture',
  'Community',
  'Webinars',
])
  await db.eventCategory.upsert({
    where: { name },
    update: {},
    create: { name, slug: name.toLowerCase().replaceAll(' & ', '-').replaceAll(' ', '-') },
  });
if (process.env.SEED_DEMO === 'true') {
  const password = process.env.SEED_OWNER_PASSWORD || 'GatherDemo!2026';
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const owner = await db.user.upsert({
    where: { email: 'owner@gather.local' },
    update: {},
    create: {
      name: 'Alex Morgan',
      email: 'owner@gather.local',
      passwordHash,
      emailVerifiedAt: new Date(),
      phone: '9999999999',
    },
  });
  await db.user.upsert({
    where: { email: 'admin@gather.local' },
    update: {},
    create: {
      name: 'Platform Admin',
      email: 'admin@gather.local',
      passwordHash,
      emailVerifiedAt: new Date(),
      isSuperAdmin: true,
    },
  });
  let org = await db.organization.findUnique({ where: { slug: 'forma-collective' } });
  if (!org)
    org = await db.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: 'Forma Collective',
          slug: 'forma-collective',
          description:
            'A space for curious minds. We bring people together through thoughtful experiences in design, technology, and culture.',
          industry: 'Creative & professional events',
          contactEmail: 'hello@forma.example',
          timezone: 'Asia/Kolkata',
          isDemo: true,
        },
      });
      const roles = await installRoles(tx, org.id);
      await tx.organizationMembership.create({
        data: {
          organizationId: org.id,
          userId: owner.id,
          roleId: roles.find((r) => r.name === 'Owner')!.id,
        },
      });
      const trialEndsAt = new Date(Date.now() + 7 * 86400000);
      await tx.subscription.create({
        data: {
          organizationId: org.id,
          planId: (await tx.subscriptionPlan.findUniqueOrThrow({ where: { name: 'Professional' } }))
            .id,
          trialEndsAt,
          currentPeriodEnd: trialEndsAt,
        },
      });
      return org;
    });
  await seedDemoEvents(db, org);
  console.log(
    'Demo workspace seeded with sample events. No synthetic bookings, attendance, or revenue.',
  );
}
await db.$disconnect();
