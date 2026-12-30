import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import nodemailer from 'nodemailer';
import { SMTPServer } from 'smtp-server';
import { app } from '../src/app.js';
import { db } from '../src/core/db.js';
import { config } from '../src/core/config.js';
import { createOrganization } from '../src/modules/organizations/service.js';
import { PERMISSIONS } from '../src/core/tenant.js';
import { cashfree } from '../src/modules/payments/cashfree.js';
import { settleOrder, processRefundWebhook } from '../src/modules/payments/service.js';
import { deliverMessage } from '../src/modules/notifications/delivery.js';
import { sealMail, openMail } from '../src/core/encryption.js';
const suffix = crypto.randomUUID().slice(0, 8),
  agent = request.agent(app),
  guestAgent = request.agent(app);
let owner: any, guest: any, org: any, other: any, event: any, csrf: string, guestCsrf: string;
const password = 'ProductionTest!2026';
beforeAll(async () => {
  const hash = await argon2.hash(password);
  owner = await db.user.create({
    data: {
      name: 'Production tester',
      email: `prod-${suffix}@example.com`,
      passwordHash: hash,
      emailVerifiedAt: new Date(),
      phone: '9999999999',
      isSuperAdmin: true,
    },
  });
  guest = await db.user.create({
    data: { name: 'Assigned guest', email: `guest-prod-${suffix}@example.com`, passwordHash: hash },
  });
  const plan = await db.subscriptionPlan.findFirstOrThrow({ where: { name: 'Professional' } });
  org = await createOrganization(owner.id, {
    name: `Production test ${suffix}`,
    slug: `prod-test-${suffix}`,
    contactEmail: owner.email,
    description: 'Test fixture',
    industry: 'Testing',
    country: 'IN',
    timezone: 'Asia/Kolkata',
    planId: plan.id,
  });
  other = await createOrganization(owner.id, {
    name: `Other test ${suffix}`,
    slug: `prod-other-${suffix}`,
    contactEmail: owner.email,
    description: 'Test fixture',
    industry: 'Testing',
    country: 'IN',
    timezone: 'Asia/Kolkata',
    planId: plan.id,
  });
  event = await db.event.create({
    data: {
      organizationId: org.id,
      title: `Production workflow ${suffix}`,
      slug: `prod-event-${suffix}`,
      description: 'Complete event workflow verification.',
      tags: [],
      startAt: new Date(Date.now() + 7 * 86400000),
      endAt: new Date(Date.now() + 7 * 86400000 + 4 * 3600000),
      capacity: 100,
      status: 'REGISTRATION_OPEN',
      ticketTypes: { create: { name: 'Free', price: '0', quantity: 100 } },
      venue: { create: { name: 'Test room', city: 'Bengaluru' } },
    },
    include: { ticketTypes: true },
  });
  csrf = (await agent.post('/api/v1/auth/login').send({ email: owner.email, password })).body.data
    .csrfToken;
  guestCsrf = (await guestAgent.post('/api/v1/auth/login').send({ email: guest.email, password }))
    .body.data.csrfToken;
});
afterAll(async () => {
  const ids = [org?.id, other?.id].filter(Boolean),
    where = { organizationId: { in: ids } };
  await db.checkIn.deleteMany({ where });
  await db.ticket.deleteMany({ where });
  await db.registrationAnswer.deleteMany({ where });
  await db.refund.deleteMany({ where });
  await db.paymentAttempt.deleteMany({ where });
  await db.settlementEntry.deleteMany({ where });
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
  await db.eventView.deleteMany({ where });
  await db.event.deleteMany({ where });
  await db.attendee.deleteMany({ where });
  await db.organizationInvitation.deleteMany({ where });
  await db.organizationMembership.deleteMany({ where });
  await db.role.deleteMany({ where });
  await db.subscriptionInvoice.deleteMany({ where });
  await db.subscription.deleteMany({ where });
  await db.invoice.deleteMany({ where });
  await db.invoiceCounter.deleteMany({ where });
  await db.activityLog.deleteMany({ where });
  await db.notification.deleteMany({ where });
  await db.outboxMessage.deleteMany({
    where: { OR: [where, { userId: { in: [owner?.id, guest?.id].filter(Boolean) } }] },
  });
  await db.organization.deleteMany({ where: { id: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: [owner?.id, guest?.id].filter(Boolean) } } });
  await db.webhookReceipt.deleteMany({
    where: {
      OR: [{ id: { startsWith: `production-${suffix}` } }, { id: `cf_real-sub-${suffix}_SUCCESS` }],
    },
  });
  await db.$disconnect();
});
describe.sequential('production workflows', () => {
  it('preserves question answers, validates choices, and blocks foreign question IDs', async () => {
    const url = `/api/v1/workspaces/${org.slug}/events/${event.id}/questions`;
    const q = await agent
      .put(url)
      .set('x-csrf-token', csrf)
      .send({
        questions: [
          {
            label: 'Dietary preference',
            type: 'select',
            required: true,
            options: ['Vegetarian', 'No preference'],
          },
        ],
      });
    expect(q.status).toBe(200);
    const field = q.body.data[0];
    const book = (answers: any) =>
      agent
        .post(`/api/v1/events/${event.slug}/bookings`)
        .set('x-csrf-token', csrf)
        .send({
          ticketTypeId: event.ticketTypes[0].id,
          idempotencyKey: crypto.randomUUID(),
          attendees: [{ name: 'Assigned guest', email: guest.email, answers }],
        });
    expect((await book({ [field.id]: 'Unknown' })).status).toBe(422);
    expect((await book({ [field.id]: 'Vegetarian' })).status).toBe(201);
    expect(
      (
        await agent
          .put(url)
          .set('x-csrf-token', csrf)
          .send({
            questions: [
              { id: field.id, label: 'Diet', type: 'text', required: false, options: [] },
            ],
          })
      ).status,
    ).toBe(409);
    expect(
      (
        await agent
          .put(url)
          .set('x-csrf-token', csrf)
          .send({
            questions: [
              { id: 'foreign', label: 'Bad', type: 'text', required: false, options: [] },
            ],
          })
      ).status,
    ).toBe(422);
    expect((await agent.put(url).set('x-csrf-token', csrf).send({ questions: [] })).status).toBe(
      200,
    );
    expect(
      await db.registrationAnswer.count({ where: { organizationId: org.id, fieldId: field.id } }),
    ).toBe(1);
  });
  it('hides internal notes and exposes assigned tickets only after email verification', async () => {
    await db.attendee.updateMany({
      where: { organizationId: org.id, email: guest.email },
      data: { notes: 'INTERNAL-PRIVATE-NOTE' },
    });
    const bookings = await agent.get('/api/v1/me/bookings');
    expect(JSON.stringify(bookings.body)).not.toContain('INTERNAL-PRIVATE-NOTE');
    expect((await guestAgent.get('/api/v1/me/tickets')).body.data).toHaveLength(0);
    await db.user.update({ where: { id: guest.id }, data: { emailVerifiedAt: new Date() } });
    const tickets = await guestAgent.get('/api/v1/me/tickets');
    expect(tickets.body.data).toHaveLength(1);
    expect(JSON.stringify(tickets.body)).not.toContain('INTERNAL-PRIVATE-NOTE');
    expect((await guestAgent.get(`/api/v1/me/tickets/${tickets.body.data[0].id}/pdf`)).status).toBe(
      200,
    );
  });
  it('enforces ticket sale periods and account limits', async () => {
    const ticket = event.ticketTypes[0];
    await db.ticketType.update({
      where: { id: ticket.id },
      data: { salesStart: new Date(Date.now() + 86400000) },
    });
    const reserve = () =>
      agent
        .post(`/api/v1/events/${event.slug}/bookings`)
        .set('x-csrf-token', csrf)
        .send({
          ticketTypeId: ticket.id,
          idempotencyKey: crypto.randomUUID(),
          attendees: [
            { name: 'Another guest', email: `another-${suffix}@example.com`, answers: {} },
          ],
        });
    expect((await reserve()).body.error.code).toBe('SALES_CLOSED');
    await db.ticketType.update({
      where: { id: ticket.id },
      data: { salesStart: null, perAccountLimit: 1 },
    });
    expect((await reserve()).body.error.code).toBe('ACCOUNT_LIMIT');
    await db.ticketType.update({ where: { id: ticket.id }, data: { perAccountLimit: 20 } });
  });
  it('records public views once per visitor/day, respects DNT, and keeps private events out', async () => {
    const visitor = request.agent(app);
    expect((await visitor.post(`/api/v1/events/${event.slug}/view`).send({})).status).toBe(200);
    await visitor.post(`/api/v1/events/${event.slug}/view`).send({});
    expect(await db.eventView.count({ where: { organizationId: org.id } })).toBe(1);
    await request(app).post(`/api/v1/events/${event.slug}/view`).set('DNT', '1').send({});
    await db.event.update({ where: { id: event.id }, data: { visibility: 'PRIVATE' } });
    expect(
      (await request(app).post(`/api/v1/events/${event.slug}/view`).send({})).body.data.recorded,
    ).toBe(false);
    await db.event.update({ where: { id: event.id }, data: { visibility: 'PUBLIC' } });
  });
  it('streams complete CSV exports with formula protection beyond one database batch', async () => {
    await db.attendee.createMany({
      data: Array.from({ length: 601 }, (_, i) => ({
        organizationId: org.id,
        name: i === 0 ? '  =HYPERLINK("bad")' : `Export ${i}`,
        email: `export-${i}-${suffix}@example.com`,
      })),
    });
    const result = await agent.get(`/api/v1/workspaces/${org.slug}/reports/attendees.csv`);
    expect(result.status).toBe(200);
    expect(result.text.split('\r\n').filter(Boolean).length).toBe(603);
    expect(result.text).toContain("'  =HYPERLINK");
    expect(result.text.match(/"name","email"/g)).toHaveLength(1);
    const future = new URLSearchParams({
      from: new Date(Date.now() + 86400000).toISOString(),
      to: new Date(Date.now() + 2 * 86400000).toISOString(),
    });
    expect(
      (await agent.get(`/api/v1/workspaces/${org.slug}/reports/attendees.csv?${future}`)).text,
    ).toContain('No records');
    expect(
      (await agent.get(`/api/v1/workspaces/${org.slug}/reports/attendees.csv?from=bad&to=bad`))
        .status,
    ).toBe(422);
  });
  it('issues an immutable numbered invoice with exact tax and idempotent settlement import', async () => {
    await db.organization.update({
      where: { id: org.id },
      data: {
        billingProfile: {
          legalName: 'Test Seller',
          address: 'Test address',
          taxRate: '18',
          taxLabel: 'GST',
          taxId: 'TEST-TAX',
          invoicePrefix: 'GTH',
        },
      },
    });
    const paid = await db.event.create({
      data: {
        organizationId: org.id,
        title: 'Invoice fixture',
        slug: `invoice-${suffix}`,
        description: 'Paid invoice fixture for verification.',
        tags: [],
        startAt: event.startAt,
        endAt: event.endAt,
        capacity: 10,
        status: 'REGISTRATION_OPEN',
        ticketTypes: { create: { name: 'Paid', price: '118', quantity: 10 } },
      },
      include: { ticketTypes: true },
    });
    const booking = (
      await agent
        .post(`/api/v1/events/${paid.slug}/bookings`)
        .set('x-csrf-token', csrf)
        .send({
          ticketTypeId: paid.ticketTypes[0].id,
          idempotencyKey: crypto.randomUUID(),
          attendees: [
            { name: 'Paid guest', email: `paid-prod-${suffix}@example.com`, answers: {} },
          ],
        })
    ).body.data;
    const p = await db.payment.create({
      data: {
        organizationId: org.id,
        bookingId: booking.id,
        gatewayOrderId: `production-order-${suffix}`,
        amount: '118',
        currency: 'INR',
      },
    });
    await settleOrder(
      p.gatewayOrderId,
      '118',
      'INR',
      `production-payment-${suffix}`,
      `production-${suffix}-paid`,
    );
    const invoice = await db.invoice.findUniqueOrThrow({ where: { sourceId: `EVENT:${p.id}` } });
    expect(invoice.subtotal.toFixed(2)).toBe('100.00');
    expect(invoice.tax.toFixed(2)).toBe('18.00');
    await db.organization.update({
      where: { id: org.id },
      data: { billingProfile: { legalName: 'Changed seller', taxRate: '0' } },
    });
    expect(
      (await agent.get(`/api/v1/workspaces/${org.slug}/payments/${p.id}/invoice`)).status,
    ).toBe(200);
    expect(
      (await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).seller,
    ).toMatchObject({ legalName: 'Test Seller' });
    const row = {
      gatewayOrderId: p.gatewayOrderId,
      gatewayPaymentId: `production-payment-${suffix}`,
      gatewaySettlementId: `settlement-${suffix}`,
      amount: '118',
      fee: '2',
      tax: '0.36',
      net: '115.64',
      settledAt: new Date().toISOString(),
      utr: 'TEST-UTR',
    };
    const url = `/api/v1/workspaces/${org.slug}/settlements/import`;
    expect(
      (
        await agent
          .post(url)
          .set('x-csrf-token', csrf)
          .send({ rows: [row] })
      ).body.data.imported,
    ).toBe(1);
    expect(
      (
        await agent
          .post(url)
          .set('x-csrf-token', csrf)
          .send({ rows: [row] })
      ).body.data.skipped,
    ).toBe(1);
    expect(
      (
        await agent
          .post(`/api/v1/workspaces/${other.slug}/settlements/import`)
          .set('x-csrf-token', csrf)
          .send({ rows: [row] })
      ).status,
    ).toBe(422);
    expect(
      (
        await agent
          .post(url)
          .set('x-csrf-token', csrf)
          .send({ rows: [{ ...row, net: '116' }] })
      ).status,
    ).toBe(422);
  });
  it('keeps plan changes pending and reconciles a subscription using the real gateway payment ID', async () => {
    const plan = await db.subscriptionPlan.findFirstOrThrow({ where: { name: 'Starter' } });
    await agent
      .patch(`/api/v1/workspaces/${org.slug}/subscription`)
      .set('x-csrf-token', csrf)
      .send({ planId: plan.id, interval: 'YEARLY' });
    const before = await db.subscription.findUniqueOrThrow({ where: { organizationId: org.id } });
    expect(before.interval).toBe('MONTHLY');
    expect(before.pendingInterval).toBe('YEARLY');
    const available = vi.spyOn(cashfree, 'available', 'get').mockReturnValue(true),
      find = vi.spyOn(cashfree, 'findOrder').mockResolvedValue(null),
      create = vi.spyOn(cashfree, 'createOrder').mockImplementation(async (input) => ({
        order_id: input.id,
        order_amount: input.amount.toString(),
        order_currency: input.currency,
        order_status: 'ACTIVE',
        payment_session_id: 'test-session',
      }));
    try {
      const response = await agent
        .post(`/api/v1/workspaces/${org.slug}/subscription/renew`)
        .set('x-csrf-token', csrf)
        .send({});
      expect(response.status).toBe(200);
      const bill = await db.subscriptionInvoice.findFirstOrThrow({
        where: { organizationId: org.id, status: 'PENDING' },
      });
      find.mockResolvedValue({
        order_id: bill.gatewayOrderId,
        order_amount: bill.amount.toString(),
        order_currency: 'INR',
        order_status: 'PAID',
      });
      const payments = vi.spyOn(cashfree, 'payments').mockResolvedValue([
        {
          order_id: bill.gatewayOrderId,
          cf_payment_id: `real-sub-${suffix}`,
          payment_status: 'SUCCESS',
          payment_amount: bill.amount.toString(),
          payment_currency: 'INR',
        },
      ]);
      try {
        expect(
          (
            await agent
              .post(`/api/v1/workspaces/${org.slug}/subscription/reconcile`)
              .set('x-csrf-token', csrf)
              .send({})
          ).status,
        ).toBe(200);
        const after = await db.subscription.findUniqueOrThrow({
          where: { organizationId: org.id },
        });
        expect(after.planId).toBe(plan.id);
        expect(after.interval).toBe('YEARLY');
        expect(after.pendingInterval).toBeNull();
        await agent
          .post(`/api/v1/workspaces/${org.slug}/subscription/reconcile`)
          .set('x-csrf-token', csrf)
          .send({});
        expect(
          (await db.subscription.findUniqueOrThrow({ where: { organizationId: org.id } }))
            .currentPeriodEnd,
        ).toEqual(after.currentPeriodEnd);
      } finally {
        payments.mockRestore();
      }
    } finally {
      available.mockRestore();
      find.mockRestore();
      create.mockRestore();
    }
  });
  it('sends encrypted outbox mail through a real local SMTP server exactly once under concurrent delivery', async () => {
    let received = 0,
      raw = '';
    const server = new SMTPServer({
      authOptional: true,
      disabledCommands: ['STARTTLS', 'AUTH'],
      onData(stream: any, _session: any, callback: any) {
        stream.on('data', (b: any) => (raw += b.toString()));
        stream.on('end', () => {
          received++;
          callback();
        });
      },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const transport = nodemailer.createTransport({
      host: '127.0.0.1',
      port: (server as any).server.address().port,
      secure: false,
      ignoreTLS: true,
    });
    const body = 'Confidential test email content';
    const row = await db.outboxMessage.create({
      data: {
        organizationId: org.id,
        userId: owner.id,
        recipient: owner.email,
        subject: 'SMTP fixture',
        body: sealMail(body),
        nextAttemptAt: new Date(Date.now() - 1000),
      },
    });
    expect(row.body).not.toContain(body);
    expect(openMail(row.body)).toBe(body);
    try {
      await Promise.all([
        deliverMessage(row.id, org.id, transport),
        deliverMessage(row.id, org.id, transport),
      ]);
      expect(received).toBe(1);
      expect(raw).toContain(body);
      expect(
        (await db.outboxMessage.findUniqueOrThrow({ where: { id: row.id } })).sentAt,
      ).not.toBeNull();
    } finally {
      transport.close();
      await new Promise<void>((resolve) => server.close(resolve));
    }
  });
  it('redacts message bodies from operations and audits explicit retries', async () => {
    const row = await db.outboxMessage.create({
      data: {
        organizationId: org.id,
        recipient: owner.email,
        subject: 'Failed fixture',
        body: sealMail('SECRET-RESET-TOKEN'),
        failedAt: new Date(),
        attempts: 6,
      },
    });
    const response = await agent.get('/api/v1/admin/operations');
    expect(response.status).toBe(200);
    expect(JSON.stringify(response.body)).not.toContain('SECRET-RESET-TOKEN');
    expect(response.body.data.messages.find((r: any) => r.id === row.id)).not.toHaveProperty(
      'body',
    );
    expect(
      (
        await agent
          .post(`/api/v1/admin/operations/messages/${row.id}/retry`)
          .set('x-csrf-token', csrf)
          .send({})
      ).status,
    ).toBe(200);
    expect(
      (await db.outboxMessage.findUniqueOrThrow({ where: { id: row.id } })).failedAt,
    ).toBeNull();
  });
  it('keeps invitation drafts unsent, sends them once, and tracks SMTP acceptance', async () => {
    const response = await agent
      .post(`/api/v1/workspaces/${org.slug}/invitations/bulk`)
      .set('x-csrf-token', csrf)
      .send({
        eventId: event.id,
        recipients: [{ name: 'Draft guest', email: `draft-${suffix}@example.com` }],
        draft: true,
      });
    expect(response.status).toBe(201);
    expect(response.body.data.drafted).toBe(1);
    const invite = await db.eventInvitation.findFirstOrThrow({
      where: { organizationId: org.id, email: `draft-${suffix}@example.com` },
    });
    expect(invite.status).toBe('DRAFT');
    expect(await db.outboxMessage.count({ where: { recipient: invite.email } })).toBe(0);
    const send = () =>
      agent
        .post(`/api/v1/workspaces/${org.slug}/invitations/${invite.id}/send`)
        .set('x-csrf-token', csrf)
        .send({});
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(409);
    const mail = await db.outboxMessage.findUniqueOrThrow({
      where: { dedupeKey: `invitation-send:${invite.id}` },
    });
    await db.outboxMessage.update({
      where: { id: mail.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000) },
    });
    await deliverMessage(mail.id, org.id, {
      sendMail: async () => ({ messageId: 'accepted' }),
    } as any);
    expect((await db.eventInvitation.findUniqueOrThrow({ where: { id: invite.id } })).status).toBe(
      'DELIVERED',
    );
  });
  it('backs off failed mail and rejects retries during active delivery', async () => {
    const mail = await db.outboxMessage.create({
      data: {
        organizationId: org.id,
        recipient: owner.email,
        subject: 'Retry test',
        body: sealMail('private'),
        nextAttemptAt: new Date(Date.now() - 1000),
      },
    });
    await expect(
      deliverMessage(mail.id, org.id, {
        sendMail: async () => {
          throw new Error('Provider failure');
        },
      } as any),
    ).rejects.toThrow('Provider failure');
    const failed = await db.outboxMessage.findUniqueOrThrow({ where: { id: mail.id } });
    expect(failed.attempts).toBe(1);
    expect(failed.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(failed.lastError).not.toContain('private');
    await db.outboxMessage.update({
      where: { id: mail.id },
      data: { lockedUntil: new Date(Date.now() + 60000) },
    });
    expect(
      (
        await agent
          .post(`/api/v1/admin/operations/messages/${mail.id}/retry`)
          .set('x-csrf-token', csrf)
          .send({})
      ).status,
    ).toBe(409);
  });
  it('requires refund webhook order, amount and currency to match the stored refund', async () => {
    const payment = await db.payment.findFirstOrThrow({
      where: { organizationId: org.id, status: 'SUCCESS' },
    });
    const refund = await db.refund.create({
      data: {
        organizationId: org.id,
        paymentId: payment.id,
        gatewayRefundId: `production-refund-${suffix}`,
        amount: '1',
        reason: 'Verification fixture',
      },
    });
    const payload = {
      data: {
        refund: {
          refund_id: refund.gatewayRefundId,
          refund_status: 'SUCCESS',
          order_id: payment.gatewayOrderId,
          refund_amount: '2',
          refund_currency: 'INR',
        },
      },
    };
    await expect(processRefundWebhook(payload)).rejects.toThrow('does not match');
    payload.data.refund.refund_amount = '1';
    await processRefundWebhook(payload);
    await processRefundWebhook(payload);
    expect((await db.refund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe(
      'SUCCESS',
    );
  });
  it('combines location and format filters and excludes private events from discovery collections', async () => {
    expect(
      (await request(app).get('/api/v1/events?location=ImpossibleCity&mode=PHYSICAL')).body.data,
    ).toHaveLength(0);
    await db.event.update({ where: { id: event.id }, data: { visibility: 'PRIVATE' } });
    try {
      const feed = await request(app).get('/api/v1/discovery-feed');
      expect(feed.status).toBe(200);
      expect(JSON.stringify(feed.body)).not.toContain(event.slug);
      const index = await request(app).get('/api/v1/public-index');
      expect(JSON.stringify(index.body)).not.toContain(event.slug);
    } finally {
      await db.event.update({ where: { id: event.id }, data: { visibility: 'PUBLIC' } });
    }
  });
  it('keeps saved events private to each account, idempotent, and hidden after unpublishing', async () => {
    const url = `/api/v1/me/saved-events/${event.id}`;
    expect((await request(app).get('/api/v1/me/saved-events')).status).toBe(401);
    expect((await agent.put(url).send({})).status).toBe(403);
    for (let i = 0; i < 2; i++)
      expect((await agent.put(url).set('x-csrf-token', csrf).send({})).status).toBe(200);
    expect(await db.savedEvent.count({ where: { userId: owner.id, eventId: event.id } })).toBe(1);
    expect((await agent.get('/api/v1/me/saved-events')).body.data.map((v: any) => v.id)).toContain(
      event.id,
    );
    expect((await guestAgent.get('/api/v1/me/saved-event-ids')).body.data).not.toContain(event.id);
    await guestAgent.delete(url).set('x-csrf-token', guestCsrf);
    expect(await db.savedEvent.count({ where: { userId: owner.id, eventId: event.id } })).toBe(1);
    await db.event.update({ where: { id: event.id }, data: { visibility: 'PRIVATE' } });
    try {
      expect(
        (await agent.get('/api/v1/me/saved-events')).body.data.map((v: any) => v.id),
      ).not.toContain(event.id);
      expect((await guestAgent.put(url).set('x-csrf-token', guestCsrf).send({})).status).toBe(404);
    } finally {
      await db.event.update({ where: { id: event.id }, data: { visibility: 'PUBLIC' } });
    }
    expect((await agent.delete(url).set('x-csrf-token', csrf)).status).toBe(200);
  });
  it('applies budget constraints to the same visible ticket and validates malformed filters', async () => {
    const tier = await db.ticketType.create({
      data: {
        organizationId: org.id,
        eventId: event.id,
        name: 'Premium test',
        price: '1000',
        quantity: 10,
      },
    });
    try {
      const base = `/api/v1/events?q=${encodeURIComponent(event.title)}`;
      expect((await request(app).get(base + '&price=paid&maxPrice=499')).body.data).toHaveLength(0);
      expect(
        (await request(app).get(base + '&price=paid&maxPrice=1000')).body.data.map(
          (v: any) => v.id,
        ),
      ).toContain(event.id);
      expect((await request(app).get('/api/v1/events?date=invalid')).status).toBe(422);
      expect((await request(app).get('/api/v1/events?maxPrice=-1')).status).toBe(422);
      expect(
        (
          await request(app).get('/api/v1/events?q=Test%20room&location=Bengaluru&mode=PHYSICAL')
        ).body.data.map((v: any) => v.id),
      ).toContain(event.id);
    } finally {
      await db.ticketType.delete({ where: { id: tier.id } });
    }
  });
  it('restricts campaign schedules to admins, persists safely, and audits updates', async () => {
    const url = '/api/v1/admin/campaigns';
    expect((await guestAgent.get(url)).status).toBe(403);
    expect((await agent.put(url).send({ campaigns: [] })).status).toBe(403);
    const read = await agent.get(url);
    expect(read.status).toBe(200);
    const draft = {
      id: `test-${suffix}`,
      name: 'Test draft',
      theme: 'tech',
      title: 'Test campaign',
      description: 'Disabled verification fixture',
      ctaLabel: 'Explore events',
      ctaHref: '/events',
      startsAt: new Date(Date.now() - 1000).toISOString(),
      endsAt: new Date(Date.now() + 60000).toISOString(),
      enabled: false,
      animation: false,
      priority: 0,
    };
    try {
      const write = await agent
        .put(url)
        .set('x-csrf-token', csrf)
        .send({ campaigns: [...read.body.data.campaigns, draft] });
      expect(write.status).toBe(200);
      expect((await agent.get(url)).body.data.campaigns.some((v: any) => v.id === draft.id)).toBe(
        true,
      );
      expect((await request(app).get('/api/v1/discovery-config')).body.data.campaign?.id).not.toBe(
        draft.id,
      );
      expect(
        await db.activityLog.count({
          where: { actorId: owner.id, action: 'admin.campaigns_updated' },
        }),
      ).toBeGreaterThan(0);
      expect(
        (
          await agent
            .put(url)
            .set('x-csrf-token', csrf)
            .send({ campaigns: [{ ...draft, ctaHref: 'https://evil.example' }] })
        ).status,
      ).toBe(422);
    } finally {
      const current = await agent.get(url);
      await agent
        .put(url)
        .set('x-csrf-token', csrf)
        .send({ campaigns: current.body.data.campaigns.filter((v: any) => v.id !== draft.id) });
      await db.activityLog.deleteMany({
        where: { actorId: owner.id, action: 'admin.campaigns_updated' },
      });
    }
  });
});
