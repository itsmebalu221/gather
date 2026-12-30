import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
test('an organizer creates and publishes a free event, then an attendee books and downloads a ticket', async ({
  page,
}) => {
  test.setTimeout(180000);
  const db = new PrismaClient(),
    suffix = crypto.randomUUID().slice(0, 8),
    title = `QA booking journey ${suffix}`,
    email = `browser-qa-${suffix}@example.com`;
  let eventId: string | null = null;
  try {
    await page.goto('/login');
    await page.getByLabel('Email address', { exact: true }).fill('owner@gather.local');
    await page
      .getByLabel('Password', { exact: true })
      .fill(process.env.SEED_OWNER_PASSWORD || process.env.E2E_OWNER_PASSWORD || 'GatherDemo!2026');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/org\/forma-collective$/);
    await page.getByRole('link', { name: 'Create event', exact: true }).click();
    await page.getByLabel('Event name', { exact: true }).fill(title);
    await page
      .getByLabel('A short introduction', { exact: true })
      .fill('A temporary event for an automated booking test.');
    await page
      .getByLabel('About the experience', { exact: true })
      .fill(
        'This temporary event verifies creation, publishing, registration, and PDF ticket delivery.',
      );
    await page.getByLabel('Venue name', { exact: true }).fill('QA test venue');
    await page.getByLabel('City', { exact: true }).fill('Bengaluru');
    await page.getByRole('button', { name: 'Create draft event', exact: true }).click();
    await expect(page).toHaveURL(/\/org\/forma-collective\/events\/(?!create$)[^/]+$/);
    eventId = new URL(page.url()).pathname.split('/').pop()!;
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Edit questions', exact: true }).click();
    await page.getByRole('button', { name: 'Add question', exact: true }).click();
    await page.getByLabel('Question label', { exact: true }).fill('Dietary preference');
    await page.getByRole('combobox', { name: 'Answer type', exact: true }).selectOption('select');
    await page.getByLabel(/^Choices/).fill('Vegetarian\nNo preference');
    await page.getByLabel('Required question', { exact: true }).check();
    await page.getByRole('button', { name: 'Save form', exact: true }).click();
    await expect(page.getByText('Dietary preference', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Edit schedule', exact: true }).click();
    await page.getByRole('button', { name: 'Add session', exact: true }).click();
    await page.getByLabel('Session title', { exact: true }).fill('A thoughtful opening');
    await page.getByLabel('Speaker (optional)', { exact: true }).fill('QA Speaker');
    await page.getByRole('button', { name: 'Save schedule', exact: true }).click();
    await expect(page.getByText('A thoughtful opening', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Publish & open registration', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm change', exact: true }).click();
    const publicLink = page.getByRole('link', { name: 'View event page', exact: true });
    await expect(publicLink).toBeVisible();
    await page.goto((await publicLink.getAttribute('href'))!);
    await page.getByRole('button', { name: 'Register for free', exact: true }).click();
    await page.getByLabel('Full name', { exact: true }).fill('Browser QA Guest');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Dietary preference').selectOption('Vegetarian');
    await page.getByRole('button', { name: 'Review booking', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'One last look.', exact: true })).toBeVisible();
    await mkdir('.local/verification/consumer', { recursive: true });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(page.getByRole('dialog')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await page.screenshot({
        path: `.local/verification/consumer/booking-review-${width}.png`,
        animations: 'disabled',
        fullPage: false,
      });
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
    }

    await page.getByRole('button', { name: 'Confirm registration', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/tickets(?:\?confirmed=1)?$/);
    const ticket = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await expect(
      ticket.getByRole('img', { name: 'Secure QR ticket for Browser QA Guest' }),
    ).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.screenshot({
        path: `.local/verification/consumer/digital-pass-${width}.png`,
        animations: 'disabled',
        fullPage: true,
      });
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
    }
    const calendar = page.waitForEvent('download');
    await ticket.getByRole('button', { name: 'Add to calendar', exact: true }).click();
    expect((await calendar).suggestedFilename()).toMatch(/\.ics$/);
    const download = page.waitForEvent('download');
    await ticket.getByRole('link', { name: 'Download ticket', exact: true }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  } finally {
    // Exact fixture identity; no reset or deletion of unrelated workspace data.
    const event =
      (eventId ? await db.event.findUnique({ where: { id: eventId } }) : null) ??
      (await db.event.findFirst({ where: { title, organization: { slug: 'forma-collective' } } }));
    if (event && event.title === title) {
      const organizationId = event.organizationId;
      const registrationWhere = { organizationId, eventId: event.id };
      const bookings = await db.booking.findMany({
        where: registrationWhere,
        select: { id: true },
      });
      await db.$transaction(async (tx) => {
        await tx.checkIn.deleteMany({
          where: { organizationId, ticket: { registration: { eventId: event.id } } },
        });
        await tx.ticket.deleteMany({
          where: { organizationId, registration: { eventId: event.id } },
        });
        await tx.registrationAnswer.deleteMany({
          where: { organizationId, registration: { eventId: event.id } },
        });
        await tx.registration.deleteMany({ where: registrationWhere });
        await tx.booking.deleteMany({ where: registrationWhere });
        await tx.eventSchedule.deleteMany({ where: registrationWhere });
        await tx.eventVenue.deleteMany({ where: registrationWhere });
        await tx.ticketType.deleteMany({ where: registrationWhere });
        await tx.registrationField.deleteMany({ where: registrationWhere });
        await tx.eventView.deleteMany({ where: { eventId: event.id, organizationId } });
        await tx.event.delete({ where: { id_organizationId: { id: event.id, organizationId } } });
        await tx.attendee.deleteMany({
          where: { organizationId, email, registrations: { none: {} } },
        });
        await tx.outboxMessage.deleteMany({
          where: { organizationId, subject: { contains: title } },
        });
        await tx.notification.deleteMany({ where: { organizationId, body: { contains: title } } });
        await tx.activityLog.deleteMany({
          where: { organizationId, entityId: { in: [event.id, ...bookings.map((b) => b.id)] } },
        });
      });
    }
    expect(
      await db.event.count({ where: { title, organization: { slug: 'forma-collective' } } }),
    ).toBe(0);
    await db.$disconnect();
  }
});
