import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { Prisma } from '@prisma/client';
import { createHmac } from 'node:crypto';
import { app } from '../src/app.js';
import { db } from '../src/core/db.js';
import { config } from '../src/core/config.js';
import { installRoles } from '../src/modules/organizations/service.js';
import { reserveBooking } from '../src/modules/bookings/service.js';
import { settleOrder } from '../src/modules/payments/service.js';
import { cashfree } from '../src/modules/payments/cashfree.js';
import sharp from 'sharp';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
const suffix = crypto.randomUUID().slice(0, 8);
const agents = { a: request.agent(app), b: request.agent(app), finance: request.agent(app) };
let a: any,
  b: any,
  finance: any,
  orgA: any,
  orgB: any,
  eventA: any,
  eventB: any,
  paid: any,
  race: any,
  trial: any;
const csrf: Record<string, string> = {};
const password = 'TestingGather!2026';
async function createOrg(userId: string, slug: string) {
  return db.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name: slug, slug, contactEmail: `${slug}@example.com` },
    });
    const roles = await installRoles(tx, org.id);
    await tx.organizationMembership.create({
      data: { userId, organizationId: org.id, roleId: roles.find((r) => r.name === 'Owner')!.id },
    });
    await tx.subscription.create({
      data: {
        organizationId: org.id,
        planId: (await tx.subscriptionPlan.findFirstOrThrow({ where: { name: 'Professional' } }))
          .id,
        trialEndsAt: new Date(Date.now() + 86400000),
        currentPeriodEnd: new Date(Date.now() + 86400000),
      },
    });
    return org;
  });
}
async function createEvent(
  org: any,
  name: string,
  price = '0',
  quantity = 10,
  visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC',
) {
  return db.event.create({
    data: {
      organizationId: org.id,
      title: name,
      slug: `${name}-${suffix}`,
      description: 'A complete integration test event description.',
      startAt: new Date(Date.now() + 86400000),
      endAt: new Date(Date.now() + 2 * 86400000),
      capacity: quantity,
      tags: [],
      status: 'REGISTRATION_OPEN',
      visibility,
      venue: { create: { name: 'Test venue', city: 'Test city' } },
      ticketTypes: { create: { name: 'General', price, quantity } },
    },
    include: { ticketTypes: true },
  });
}
beforeAll(async () => {
  const hash = await argon2.hash(password);
  a = await db.user.create({
    data: {
      name: 'Owner A',
      email: `a-${suffix}@example.com`,
      passwordHash: hash,
      emailVerifiedAt: new Date(),
    },
  });
  b = await db.user.create({
    data: {
      name: 'Owner B',
      email: `b-${suffix}@example.com`,
      passwordHash: hash,
      emailVerifiedAt: new Date(),
    },
  });
  finance = await db.user.create({
    data: {
      name: 'Finance',
      email: `finance-${suffix}@example.com`,
      passwordHash: hash,
      emailVerifiedAt: new Date(),
    },
  });
  orgA = await createOrg(a.id, `test-a-${suffix}`);
  orgB = await createOrg(b.id, `test-b-${suffix}`);
  const role = await db.role.findFirstOrThrow({
    where: { organizationId: orgA.id, name: 'Finance Manager' },
  });
  await db.organizationMembership.create({
    data: { userId: finance.id, organizationId: orgA.id, roleId: role.id },
  });
  eventA = await createEvent(orgA, 'free');
  eventB = await createEvent(orgB, 'private', '0', 10, 'PRIVATE');
  paid = await createEvent(orgA, 'paid', '0.10');
  race = await createEvent(orgA, 'race', '0', 1);
  trial = await createEvent(orgB, 'trial');
  for (const [key, user] of Object.entries({ a, b, finance })) {
    const r = await agents[key as keyof typeof agents]
      .post('/api/v1/auth/login')
      .set('Origin', config.WEB_ORIGIN)
      .send({ email: user.email, password });
    expect(r.status).toBe(200);
    csrf[key] = r.body.data.csrfToken;
  }
});
afterAll(async () => {
  const ids = [orgA?.id, orgB?.id].filter(Boolean);
  const where = { organizationId: { in: ids } };
  await db.paymentAttempt.deleteMany({ where });
  await db.settlementEntry.deleteMany({ where });
  await db.invoice.deleteMany({ where });
  await db.invoiceCounter.deleteMany({ where });
  await db.eventView.deleteMany({ where });
  const files = await db.uploadedFile.findMany({ where });
  for (const file of files) {
    const base = path.resolve(process.env.UPLOAD_DIR || '.local/uploads');
    const target = path.resolve(base, file.storageKey);
    if (target.startsWith(base + path.sep)) await unlink(target).catch(() => {});
  }
  await db.uploadedFile.deleteMany({ where });
  await db.checkIn.deleteMany({ where });
  await db.ticket.deleteMany({ where });
  await db.registrationAnswer.deleteMany({ where });
  await db.refund.deleteMany({ where });
  await db.payment.deleteMany({ where });
  await db.registration.deleteMany({ where });
  await db.refundRequest.deleteMany({ where });
  await db.booking.deleteMany({ where });
  await db.waitlistEntry.deleteMany({ where });
  await db.eventInvitation.deleteMany({ where });
  await db.invitationCampaign.deleteMany({ where });
  await db.registrationField.deleteMany({ where });
  await db.eventSchedule.deleteMany({ where });
  await db.eventVenue.deleteMany({ where });
  await db.ticketType.deleteMany({ where });
  await db.event.deleteMany({ where });
  await db.attendee.deleteMany({ where });
  await db.organizationInvitation.deleteMany({ where });
  await db.organizationMembership.deleteMany({ where });
  await db.role.deleteMany({ where });
  await db.subscriptionInvoice.deleteMany({ where });
  await db.subscription.deleteMany({ where });
  await db.activityLog.deleteMany({ where });
  await db.notification.deleteMany({ where });
  await db.outboxMessage.deleteMany({ where });
  await db.organization.deleteMany({ where: { id: { in: ids } } });
  await db.webhookReceipt.deleteMany({
    where: {
      OR: [{ id: { startsWith: `test-${suffix}` } }, { id: { startsWith: `cf_test-${suffix}` } }],
    },
  });
  await db.user.deleteMany({ where: { id: { in: [a?.id, b?.id, finance?.id].filter(Boolean) } } });
  await db.$disconnect();
});
describe.sequential('tenant-safe API and transactional workflows', () => {
  it('does not treat a workspace slug as authorization', async () => {
    expect((await agents.a.get(`/api/v1/workspaces/${orgB.slug}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/workspaces/${orgA.slug}`)).status).toBe(401);
  });
  it('blocks cross-tenant resource reads and mutations within an authorized workspace', async () => {
    expect((await agents.a.get(`/api/v1/workspaces/${orgA.slug}/events/${eventB.id}`)).status).toBe(
      404,
    );
    expect(
      (
        await agents.a
          .post(`/api/v1/workspaces/${orgA.slug}/events/${eventB.id}/transition`)
          .set('x-csrf-token', csrf.a)
          .send({ status: 'CANCELLED' })
      ).status,
    ).toBe(404);
  });
  it('enforces RBAC regardless of frontend navigation', async () => {
    expect(
      (
        await agents.finance
          .post(`/api/v1/workspaces/${orgA.slug}/events/${eventA.id}/transition`)
          .set('x-csrf-token', csrf.finance)
          .send({ status: 'CANCELLED' })
      ).status,
    ).toBe(403);
    expect((await agents.finance.get(`/api/v1/workspaces/${orgA.slug}/finance`)).status).toBe(200);
  });
  it('blocks ordinary members from platform administration', async () =>
    expect((await agents.a.get('/api/v1/admin/users')).status).toBe(403));
  it('rejects missing CSRF and cross-site mutations', async () => {
    expect((await agents.a.post('/api/v1/auth/logout')).status).toBe(403);
    expect(
      (
        await agents.a
          .patch('/api/v1/me')
          .set('Origin', 'https://attacker.example')
          .set('x-csrf-token', csrf.a)
          .send({ name: 'Attacker' })
      ).status,
    ).toBe(403);
  });
  it('never leaks private events through discovery or direct public reads', async () => {
    const r = await request(app).get(`/api/v1/events?q=private-${suffix}`);
    expect(r.body.data.some((e: any) => e.id === eventB.id)).toBe(false);
    expect((await request(app).get(`/api/v1/events/${eventB.slug}`)).status).toBe(404);
  });
  it('returns an idempotent free booking and exactly one opaque ticket', async () => {
    const input = {
      ticketTypeId: eventA.ticketTypes[0].id,
      idempotencyKey: crypto.randomUUID(),
      attendees: [{ name: 'Guest one', email: `guest-${suffix}@example.com`, answers: {} }],
    };
    const first = await reserveBooking(a.id, eventA.slug, input),
      second = await reserveBooking(a.id, eventA.slug, input);
    expect(first.id).toBe(second.id);
    expect(first.status).toBe('CONFIRMED');
    const tickets = await db.ticket.findMany({ where: { registration: { bookingId: first.id } } });
    expect(tickets).toHaveLength(1);
    expect(tickets[0].reference).not.toContain('guest');
    expect(tickets[0].reference.length).toBeGreaterThan(40);
    await expect(
      reserveBooking(a.id, eventA.slug, {
        ...input,
        attendees: [{ name: 'Different', email: 'different@example.com', answers: {} }],
      }),
    ).rejects.toThrow('another booking');
  });
  it('prevents overselling the final ticket under concurrent bookings', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        reserveBooking(a.id, race.slug, {
          ticketTypeId: race.ticketTypes[0].id,
          idempotencyKey: crypto.randomUUID(),
          attendees: [
            { name: `Race guest ${i}`, email: `race-${i}-${suffix}@example.com`, answers: {} },
          ],
        }),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const inventory = await db.ticketType.findUniqueOrThrow({
      where: { id: race.ticketTypes[0].id },
    });
    expect(inventory.sold).toBe(1);
    expect(inventory.reserved).toBe(0);
  });
  it('performs a check-in once and rejects a duplicate and foreign tenant', async () => {
    const t = await db.ticket.findFirstOrThrow({ where: { organizationId: orgA.id } });
    expect(
      (
        await agents.b
          .post(`/api/v1/workspaces/${orgB.slug}/checkins`)
          .set('x-csrf-token', csrf.b)
          .send({ reference: t.reference })
      ).status,
    ).toBe(404);
    const first = await agents.a
      .post(`/api/v1/workspaces/${orgA.slug}/checkins`)
      .set('x-csrf-token', csrf.a)
      .send({ reference: t.reference });
    expect(first.status).toBe(200);
    expect(
      (
        await agents.a
          .post(`/api/v1/workspaces/${orgA.slug}/checkins`)
          .set('x-csrf-token', csrf.a)
          .send({ reference: t.reference })
      ).status,
    ).toBe(409);
  });
  it('validates payment amount and deduplicates successful settlement', async () => {
    const booking = await reserveBooking(a.id, paid.slug, {
      ticketTypeId: paid.ticketTypes[0].id,
      idempotencyKey: crypto.randomUUID(),
      attendees: [{ name: 'Paid guest', email: `paid-${suffix}@example.com`, answers: {} }],
    });
    expect(booking.total.toFixed(2)).toBe('0.10');
    const p = await db.payment.create({
      data: {
        organizationId: orgA.id,
        bookingId: booking.id,
        gatewayOrderId: `test-order-${suffix}`,
        amount: booking.total,
        currency: 'INR',
      },
    });
    await expect(
      settleOrder(
        p.gatewayOrderId,
        '1.00',
        'INR',
        `test-payment-${suffix}`,
        `test-${suffix}-mismatch`,
      ),
    ).rejects.toThrow('does not match');
    await settleOrder(
      p.gatewayOrderId,
      '0.10',
      'INR',
      `test-payment-${suffix}`,
      `test-${suffix}-success`,
    );
    await settleOrder(
      p.gatewayOrderId,
      '0.10',
      'INR',
      `test-payment-${suffix}`,
      `test-${suffix}-success`,
    );
    expect(await db.ticket.count({ where: { registration: { bookingId: booking.id } } })).toBe(1);
    expect(
      (await db.ticketType.findUniqueOrThrow({ where: { id: paid.ticketTypes[0].id } })).sold,
    ).toBe(1);
  });
  it('rejects unsigned webhooks before parsing payment data', async () => {
    const r = await request(app)
      .post('/api/v1/webhooks/cashfree')
      .set('content-type', 'application/json')
      .send('{"type":"PAYMENT_SUCCESS_WEBHOOK"}');
    expect([401, 503]).toContain(r.status);
  });
  it('verifies a signed webhook end to end and safely handles duplicate delivery', async () => {
    const booking = await reserveBooking(a.id, paid.slug, {
      ticketTypeId: paid.ticketTypes[0].id,
      idempotencyKey: crypto.randomUUID(),
      attendees: [
        { name: 'Signed webhook guest', email: `signed-${suffix}@example.com`, answers: {} },
      ],
    });
    const orderId = `signed-${suffix}`;
    await db.payment.create({
      data: {
        organizationId: orgA.id,
        bookingId: booking.id,
        gatewayOrderId: orderId,
        amount: booking.total,
        currency: 'INR',
      },
    });
    const body = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: orderId, order_amount: '0.10', order_currency: 'INR' },
        payment: {
          cf_payment_id: `test-${suffix}-signed`,
          payment_status: 'SUCCESS',
          payment_amount: '0.10',
          payment_currency: 'INR',
        },
      },
    });
    const timestamp = String(Date.now()),
      secret = 'integration-only-webhook-secret',
      original = config.CASHFREE_SECRET_KEY;
    config.CASHFREE_SECRET_KEY = secret;
    try {
      const signature = createHmac('sha256', secret)
        .update(timestamp)
        .update(body)
        .digest('base64');
      const deliver = () =>
        request(app)
          .post('/api/v1/webhooks/cashfree')
          .set('content-type', 'application/json')
          .set('x-webhook-signature', signature)
          .set('x-webhook-timestamp', timestamp)
          .send(body);
      const first = await deliver(),
        second = await deliver();
      expect(first.status).toBe(200);
      expect(second.body.data.duplicate).toBe(true);
      expect(await db.ticket.count({ where: { registration: { bookingId: booking.id } } })).toBe(1);
      expect(
        (
          await request(app)
            .post('/api/v1/webhooks/cashfree')
            .set('content-type', 'application/json')
            .set('x-webhook-signature', 'forged')
            .set('x-webhook-timestamp', timestamp)
            .send(body)
        ).status,
      ).toBe(401);
    } finally {
      config.CASHFREE_SECRET_KEY = original;
    }
  });
  it('rejects active content disguised as an image and prevents cross-tenant file reads', async () => {
    const bad = await agents.a
      .post(`/api/v1/workspaces/${orgA.slug}/files?eventId=${eventA.id}`)
      .set('x-csrf-token', csrf.a)
      .set('content-type', 'image/png')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>bad()</script></svg>'));
    expect(bad.status).toBe(422);
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#244e40' } })
      .png()
      .toBuffer();
    const upload = await agents.a
      .post(`/api/v1/workspaces/${orgA.slug}/files?eventId=${eventA.id}`)
      .set('x-csrf-token', csrf.a)
      .set('content-type', 'image/png')
      .send(png);
    expect(upload.status).toBe(201);
    const id = upload.body.data.id;
    expect((await agents.b.get(`/api/v1/workspaces/${orgB.slug}/files/${id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/media/${id}`)).status).toBe(200);
    await db.event.update({ where: { id: eventA.id }, data: { visibility: 'PRIVATE' } });
    expect((await request(app).get(`/api/v1/media/${id}`)).status).toBe(404);
    await db.event.update({ where: { id: eventA.id }, data: { visibility: 'PUBLIC' } });
  });
  it('keeps the workspace owner protected from invitation-based role changes', async () => {
    const role = await db.role.findFirstOrThrow({
      where: { organizationId: orgA.id, name: 'Admin' },
    });
    const response = await agents.a
      .post(`/api/v1/workspaces/${orgA.slug}/team/invitations`)
      .set('x-csrf-token', csrf.a)
      .send({ email: a.email, roleId: role.id });
    expect(response.status).toBe(409);
    expect(
      (
        await db.organizationMembership.findUniqueOrThrow({
          where: { organizationId_userId: { organizationId: orgA.id, userId: a.id } },
          include: { role: true },
        })
      ).role.name,
    ).toBe('Owner');
  });
  it('joins a waitlist idempotently and exports tenant-scoped PDF reports', async () => {
    const first = await agents.a
      .post(`/api/v1/events/${race.slug}/waitlist`)
      .set('x-csrf-token', csrf.a)
      .send({});
    const second = await agents.a
      .post(`/api/v1/events/${race.slug}/waitlist`)
      .set('x-csrf-token', csrf.a)
      .send({});
    expect(first.status).toBe(200);
    expect(first.body.data.id).toBe(second.body.data.id);
    const report = await agents.a.get(`/api/v1/workspaces/${orgA.slug}/reports/finance.pdf`);
    expect(report.status).toBe(200);
    expect(report.headers['content-type']).toContain('application/pdf');
  });
  it('records an attendee refund request and reconciles a mocked gateway refund', async () => {
    const payment = await db.payment.findUniqueOrThrow({
      where: { gatewayOrderId: `test-order-${suffix}` },
    });
    const response = await agents.a
      .post(`/api/v1/me/bookings/${payment.bookingId}/refund-request`)
      .set('x-csrf-token', csrf.a)
      .send({ reason: 'My plans have changed and I cannot attend.' });
    expect(response.status).toBe(200);
    const spy = vi.spyOn(cashfree, 'refund').mockResolvedValue({ refund_status: 'SUCCESS' });
    try {
      const result = await agents.a
        .post(`/api/v1/workspaces/${orgA.slug}/refund-requests/${response.body.data.id}/resolve`)
        .set('x-csrf-token', csrf.a)
        .send({ approve: true, resolution: 'Approved under the cancellation policy.' });
      expect(result.status).toBe(200);
      expect(
        (await db.booking.findUniqueOrThrow({ where: { id: payment.bookingId } })).status,
      ).toBe('REFUNDED');
    } finally {
      spy.mockRestore();
    }
  });
  it('enforces trial expiry on booking writes', async () => {
    await db.subscription.update({
      where: { organizationId: orgB.id },
      data: { trialEndsAt: new Date(Date.now() - 1000) },
    });
    await expect(
      reserveBooking(b.id, trial.slug, {
        ticketTypeId: trial.ticketTypes[0].id,
        idempotencyKey: crypto.randomUUID(),
        attendees: [{ name: 'Trial guest', email: `trial-${suffix}@example.com`, answers: {} }],
      }),
    ).rejects.toThrow('subscription needs attention');
  });
  it('revokes a session on logout', async () => {
    const r = await agents.finance.post('/api/v1/auth/logout').set('x-csrf-token', csrf.finance);
    expect(r.status).toBe(200);
    expect((await agents.finance.get(`/api/v1/workspaces/${orgA.slug}`)).status).toBe(401);
  });
});
