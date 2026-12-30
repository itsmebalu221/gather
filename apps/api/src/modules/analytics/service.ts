import { Prisma } from '@prisma/client';
import { db } from '../../core/db.js';
import type { TenantContext } from '../../core/security.js';
const zero = () => new Prisma.Decimal(0);
export async function workspaceDashboard(ctx: TenantContext) {
  const organizationId = ctx.organizationId,
    now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const canRegister = ctx.permissions.includes('registration.view'),
    canFinance = ctx.permissions.includes('finance.view');
  const [
    events,
    groups,
    financial,
    refunds,
    activity,
    upcoming,
    latest,
    subscription,
    revenueTrend,
    registrationTrend,
    teamMembers,
  ] = await Promise.all([
    db.event.findMany({
      where: { organizationId, status: { not: 'ARCHIVED' } },
      select: { id: true, title: true, status: true, startAt: true, capacity: true },
    }),
    canRegister
      ? db.registration.groupBy({
          by: ['eventId', 'status'],
          where: { organizationId },
          _count: { id: true },
        })
      : [],
    canFinance
      ? db.payment.aggregate({
          where: { organizationId, status: { in: ['SUCCESS', 'REFUNDED'] } },
          _sum: { amount: true, gatewayFee: true },
        })
      : null,
    canFinance
      ? db.refund.aggregate({
          where: { organizationId, status: 'SUCCESS' },
          _sum: { amount: true },
        })
      : null,
    db.activityLog.findMany({ where: { organizationId }, orderBy: { createdAt: 'desc' }, take: 8 }),
    db.event.findMany({
      where: {
        organizationId,
        startAt: { gte: now },
        status: { notIn: ['CANCELLED', 'ARCHIVED'] },
      },
      include: {
        venue: true,
        category: true,
        _count: {
          select: { registrations: { where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } } } },
        },
      },
      orderBy: { startAt: 'asc' },
      take: 4,
    }),
    canRegister
      ? db.registration.findMany({
          where: { organizationId },
          include: {
            attendee: { select: { name: true, email: true } },
            event: { select: { title: true } },
            booking: { select: { reference: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        })
      : [],
    db.subscription.findUnique({ where: { organizationId }, include: { plan: true } }),
    canFinance
      ? db.$queryRaw<
          { month: string; total: Prisma.Decimal }[]
        >`SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM') AS month, SUM(amount) AS total FROM "Payment" WHERE "organizationId"=${organizationId} AND status IN ('SUCCESS','REFUNDED') AND "createdAt">=${since} GROUP BY month ORDER BY month`
      : [],
    canRegister
      ? db.$queryRaw<
          { month: string; total: bigint }[]
        >`SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM') AS month, COUNT(*) AS total FROM "Registration" WHERE "organizationId"=${organizationId} AND "createdAt">=${since} GROUP BY month ORDER BY month`
      : [],
    db.organizationMembership.count({ where: { organizationId, active: true } }),
  ]);
  const confirmed = groups
    .filter((g) => ['CONFIRMED', 'CHECKED_IN'].includes(g.status))
    .reduce((s, g) => s + g._count.id, 0);
  const gross = financial?._sum.amount || zero(),
    fees = financial?._sum.gatewayFee || zero(),
    refunded = refunds?._sum.amount || zero();
  const trends = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth() + i, 1));
    const key = start.toISOString().slice(0, 7);
    return {
      month: start.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }),
      revenue: canFinance
        ? (revenueTrend.find((r) => r.month === key)?.total || zero()).toString()
        : null,
      registrations: canRegister
        ? Number(registrationTrend.find((r) => r.month === key)?.total || 0)
        : null,
    };
  });
  return {
    stats: {
      totalEvents: events.length,
      upcomingEvents: events.filter(
        (e) => e.startAt > now && !['CANCELLED', 'ARCHIVED'].includes(e.status),
      ).length,
      registrations: canRegister ? confirmed : null,
      pendingRegistrations: canRegister
        ? groups.filter((g) => g.status === 'PENDING_APPROVAL').reduce((s, g) => s + g._count.id, 0)
        : null,
      revenue: canFinance ? gross.toString() : null,
      netRevenue: canFinance ? gross.sub(refunded).sub(fees).toString() : null,
      capacity: events.reduce((s, e) => s + e.capacity, 0),
      checkins: canRegister
        ? groups.filter((g) => g.status === 'CHECKED_IN').reduce((s, g) => s + g._count.id, 0)
        : null,
      teamMembers,
    },
    trends,
    upcoming,
    latestRegistrations: latest,
    activity,
    subscription,
    performance: events.map((e) => ({
      id: e.id,
      title: e.title,
      capacity: e.capacity,
      registrations: canRegister
        ? groups
            .filter((g) => g.eventId === e.id && ['CONFIRMED', 'CHECKED_IN'].includes(g.status))
            .reduce((s, g) => s + g._count.id, 0)
        : null,
    })),
  };
}
export async function financeSummary(organizationId: string) {
  const [payments, invoices, successful, returned, pending, settlements] = await Promise.all([
    db.payment.findMany({
      where: { organizationId },
      include: {
        refunds: true,
        booking: {
          include: {
            event: { select: { title: true } },
            user: { select: { name: true, email: true } },
            ticketType: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }),
    db.subscriptionInvoice.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    db.payment.aggregate({
      where: { organizationId, status: { in: ['SUCCESS', 'REFUNDED'] } },
      _sum: { amount: true, gatewayFee: true },
    }),
    db.refund.aggregate({ where: { organizationId, status: 'SUCCESS' }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { organizationId, status: 'PENDING' }, _sum: { amount: true } }),
    db.payment.aggregate({
      where: { organizationId, status: { in: ['SUCCESS', 'REFUNDED'] }, settledAt: { not: null } },
      _sum: { amount: true, gatewayFee: true },
    }),
  ]);
  const gross = successful._sum.amount || zero(),
    fees = successful._sum.gatewayFee || zero(),
    refunds = returned._sum.amount || zero();
  return {
    gross: gross.toString(),
    net: gross.sub(refunds).sub(fees).toString(),
    refunds: refunds.toString(),
    fees: fees.toString(),
    pending: (pending._sum.amount || zero()).toString(),
    settled: (settlements._sum.amount || zero())
      .sub(settlements._sum.gatewayFee || zero())
      .toString(),
    payments,
    invoices,
    scope: 'Totals cover all records; ledger shows the most recent 500 transactions',
  };
}
