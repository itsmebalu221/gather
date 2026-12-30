import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { verifyWebhook } from '../src/modules/payments/cashfree.js';
import { subscriptionUsable } from '../src/core/entitlements.js';
import { TenantRepository, authorize, rolePermissions } from '../src/core/tenant.js';
import { csv } from '../src/core/http.js';
import { organizationSchema } from '../src/modules/organizations/service.js';
import { toUtc, zonedInput } from '../../web/src/lib/time.js';
import { addBillingPeriod } from '../src/core/calendar.js';
import {
  activeCampaign,
  campaignSchema,
  campaignCollection,
} from '../src/modules/public/campaigns.js';
import { calendarText } from '../../web/src/lib/calendar.js';

describe('discovery campaign and calendar rules', () => {
  const base = {
    id: 'winter',
    name: 'Winter plans',
    theme: 'christmas',
    title: 'Make a little time.',
    description: 'Find an experience.',
    ctaHref: '/events?price=free',
    ctaLabel: 'Explore events',
    startsAt: '2026-12-01T00:00:00Z',
    endsAt: '2027-01-01T00:00:00Z',
    enabled: true,
    animation: false,
    priority: 0,
  } as const;
  it('uses exact campaign boundaries, priority, and disabled fallback', () => {
    expect(activeCampaign([base], new Date(base.startsAt))?.id).toBe('winter');
    expect(activeCampaign([base], new Date(base.endsAt))).toBeNull();
    expect(activeCampaign([{ ...base, enabled: false }], new Date(base.startsAt))).toBeNull();
    expect(
      activeCampaign([base, { ...base, id: 'featured', priority: 5 }], new Date(base.startsAt))?.id,
    ).toBe('featured');
  });
  it('rejects unsafe links, duplicate IDs and reversed schedules', () => {
    for (const ctaHref of [
      'https://example.com',
      '//example.com',
      'javascript:alert(1)',
      '/admin',
      '/events/../../admin',
      '/events/%2e%2e/admin',
      '/events\\evil',
    ])
      expect(campaignSchema.safeParse({ ...base, ctaHref }).success).toBe(false);
    expect(campaignSchema.safeParse({ ...base, endsAt: base.startsAt }).success).toBe(false);
    expect(campaignCollection.safeParse({ campaigns: [base, base] }).success).toBe(false);
  });
  it('exports UTC calendar times and escapes content without injecting calendar properties', () => {
    const text = calendarText(
      {
        id: 'one',
        slug: 'real-plan',
        title: 'Music, art; together\nATTENDEE:untrusted',
        startAt: '2026-12-11T18:30:00+05:30',
        endAt: '2026-12-11T20:30:00+05:30',
        venue: { name: 'Hall', city: 'Bengaluru' },
      },
      'https://gather.example',
    );
    expect(text).toContain('DTSTART:20261211T130000Z');
    expect(text).toContain('Music\\, art\\; together\\nATTENDEE:untrusted');
    expect(text).not.toContain('\r\nATTENDEE:');
    const long = calendarText(
      {
        id: 'two',
        slug: 'long',
        title: 'नमस्ते 🎵'.repeat(40),
        startAt: '2026-12-11T13:00:00Z',
        endAt: '2026-12-11T15:00:00Z',
      },
      'https://gather.example',
    );
    for (const line of long.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, '')).toContain('SUMMARY:' + 'नमस्ते 🎵'.repeat(40));
  });
});
describe('security and business rules', () => {
  it('clamps renewal dates at month and leap-year boundaries', () => {
    expect(addBillingPeriod(new Date('2027-01-31T09:00:00Z'), 'MONTHLY').toISOString()).toBe(
      '2027-02-28T09:00:00.000Z',
    );
    expect(addBillingPeriod(new Date('2028-02-29T09:00:00Z'), 'YEARLY').toISOString()).toBe(
      '2029-02-28T09:00:00.000Z',
    );
  });
  const ctx = {
    organizationId: 'tenant-a',
    slug: 'tenant-a',
    userId: 'user-a',
    role: 'Finance Manager',
    permissions: [...rolePermissions['Finance Manager']],
  };
  it('forces the trusted tenant into repository queries even if a caller supplies another tenant', () =>
    expect(new TenantRepository(ctx).scope({ id: 'id', organizationId: 'tenant-b' })).toEqual({
      id: 'id',
      organizationId: 'tenant-a',
    }));
  it('denies permissions outside the assigned role', () => {
    expect(() => authorize(ctx, 'event.publish')).toThrow('Your role');
    expect(() => authorize(ctx, 'finance.refund')).not.toThrow();
  });
  it('verifies exact raw Cashfree bytes before parsing', () => {
    const body = Buffer.from('{ "amount": 1.00 }'),
      timestamp = '1796970000000',
      secret = 'sandbox_secret';
    const sig = createHmac('sha256', secret).update(timestamp).update(body).digest('base64');
    expect(() => verifyWebhook(body, sig, timestamp, secret)).not.toThrow();
    expect(() => verifyWebhook(Buffer.from('{"amount":1}'), sig, timestamp, secret)).toThrow(
      'signature',
    );
    expect(() => verifyWebhook(body, 'x', timestamp, secret)).toThrow('signature');
  });
  it('expires trials precisely and honors only an explicit grace period', () => {
    const now = new Date('2026-12-11T00:00:00Z');
    const s = { status: 'TRIALING', trialEndsAt: now, currentPeriodEnd: now, graceEndsAt: null };
    expect(subscriptionUsable(s, now)).toBe(false);
    expect(
      subscriptionUsable({ ...s, status: 'ACTIVE', currentPeriodEnd: new Date('2026-12-12') }, now),
    ).toBe(true);
    expect(
      subscriptionUsable({ ...s, status: 'PAST_DUE', graceEndsAt: new Date('2026-12-12') }, now),
    ).toBe(true);
    expect(
      subscriptionUsable({ ...s, status: 'SUSPENDED', graceEndsAt: new Date('2026-12-12') }, now),
    ).toBe(false);
  });
  it('keeps financial arithmetic exact', () => {
    expect(new Prisma.Decimal('0.10').mul(3).add('0.20').toFixed(2)).toBe('0.50');
  });
  it('neutralizes spreadsheet formulas and escapes CSV quotes', () => {
    expect(csv([{ name: '=HYPERLINK("bad")', note: 'a,b' }])).toContain('"\'=HYPERLINK(""bad"")"');
  });
  it('rejects reserved and malformed workspace slugs', () => {
    const base = { name: 'Test', contactEmail: 'test@example.com', planId: 'plan' };
    expect(organizationSchema.safeParse({ ...base, slug: 'admin' }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, slug: '../../other' }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, slug: 'a-real-team' }).success).toBe(true);
  });
  it('interprets event wall times in the chosen timezone', () => {
    expect(toUtc('2026-12-11T09:00', 'Asia/Kolkata')).toBe('2026-12-11T03:30:00.000Z');
    expect(zonedInput('2026-12-11T03:30:00Z', 'Asia/Kolkata')).toBe('2026-12-11T09:00');
    expect(() => toUtc('2026-03-08T02:30', 'America/New_York')).toThrow('does not exist');
  });
});
