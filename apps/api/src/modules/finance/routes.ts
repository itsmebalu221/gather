import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { ok, param, assert } from '../../core/http.js';
import { permit, audit } from '../../core/tenant.js';
import { importSettlements, settlementRow, syncSettlements } from './reconciliation.js';
import { billingProfileSchema, getInvoice, invoicePdf } from '../billing/service.js';
export const financeRouter = Router({ mergeParams: true });
financeRouter.get('/settlements', permit('finance.view'), async (req, res) =>
  ok(
    res,
    await db.settlementEntry.findMany({
      where: { organizationId: req.tenant!.organizationId },
      orderBy: { settledAt: 'desc' },
      take: 100,
    }),
  ),
);
financeRouter.post('/settlements/import', permit('finance.refund'), async (req, res) => {
  const { rows } = z.object({ rows: z.array(settlementRow).min(1).max(500) }).parse(req.body);
  ok(res, await importSettlements(req.tenant!, rows));
});
financeRouter.post('/settlements/sync', permit('finance.refund'), async (req, res) => {
  const { from, to } = z.object({ from: z.iso.datetime(), to: z.iso.datetime() }).parse(req.body);
  assert(
    new Date(to) > new Date(from) &&
      new Date(to).getTime() - new Date(from).getTime() <= 31 * 86400000,
    422,
    'DATE_RANGE',
    'Choose a range of up to 31 days.',
  );
  ok(res, await syncSettlements(req.tenant!, from, to));
});
financeRouter.get('/billing-profile', permit('settings.manage'), async (req, res) => {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: req.tenant!.organizationId },
  });
  ok(res, billingProfileSchema.parse(org.billingProfile));
});
financeRouter.put('/billing-profile', permit('settings.manage'), async (req, res) => {
  const profile = billingProfileSchema.parse(req.body);
  ok(
    res,
    await transaction(async (tx) => {
      await tx.organization.update({
        where: { id: req.tenant!.organizationId },
        data: { billingProfile: profile },
      });
      await audit(
        tx,
        req.tenant!,
        'billing_profile.updated',
        'Organization',
        req.tenant!.organizationId,
      );
      return profile;
    }),
  );
});
financeRouter.get(
  '/subscription/invoices/:id/pdf',
  permit('subscription.manage'),
  async (req, res) => {
    const row = await db.subscriptionInvoice.findFirst({
      where: {
        id: param(req, 'id'),
        organizationId: req.tenant!.organizationId,
        status: 'SUCCESS',
      },
    });
    assert(row, 404, 'NOT_FOUND', 'Paid subscription invoice not found.');
    const invoice = await getInvoice('SUBSCRIPTION', row.id);
    res
      .type('application/pdf')
      .attachment(`${invoice.number.replaceAll('/', '-')}.pdf`)
      .send(await invoicePdf(invoice));
  },
);
