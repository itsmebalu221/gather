import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { assert } from '../../core/http.js';
import { authorize, audit } from '../../core/tenant.js';
import type { TenantContext } from '../../core/security.js';
import { cashfree } from '../payments/cashfree.js';
const decimal = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Invalid settlement amount.');
export const settlementRow = z.object({
  gatewayOrderId: z.string(),
  gatewayPaymentId: z.string(),
  gatewaySettlementId: z.string(),
  amount: decimal,
  fee: decimal,
  tax: decimal,
  net: decimal,
  settledAt: z.iso.datetime(),
  utr: z.string().optional(),
});
export async function importSettlements(
  ctx: TenantContext,
  rows: z.infer<typeof settlementRow>[],
  source = 'STATEMENT',
) {
  authorize(ctx, 'finance.refund');
  return transaction(async (tx) => {
    let imported = 0,
      skipped = 0;
    for (const raw of rows) {
      const row = settlementRow.parse(raw);
      const p = await tx.payment.findFirst({
        where: {
          organizationId: ctx.organizationId,
          gatewayOrderId: row.gatewayOrderId,
          gatewayPaymentId: row.gatewayPaymentId,
          status: { in: ['SUCCESS', 'REFUNDED'] },
        },
      });
      assert(
        p,
        422,
        'PAYMENT_NOT_FOUND',
        'A settlement row does not match a verified payment in this workspace.',
      );
      const amount = new Prisma.Decimal(row.amount),
        fee = new Prisma.Decimal(row.fee),
        tax = new Prisma.Decimal(row.tax),
        net = new Prisma.Decimal(row.net);
      assert(
        p.amount.equals(amount) && amount.sub(fee).sub(tax).equals(net),
        422,
        'SETTLEMENT_MISMATCH',
        'Settlement amount, fees, tax and net do not reconcile.',
      );
      const key = {
        organizationId: ctx.organizationId,
        gatewaySettlementId: row.gatewaySettlementId,
        gatewayPaymentId: row.gatewayPaymentId,
      };
      const old = await tx.settlementEntry.findUnique({
        where: { organizationId_gatewaySettlementId_gatewayPaymentId: key },
      });
      if (old) {
        assert(
          old.amount.equals(amount) &&
            old.fee.equals(fee) &&
            old.tax.equals(tax) &&
            old.net.equals(net),
          409,
          'SETTLEMENT_CONFLICT',
          'A recorded settlement differs from this statement.',
        );
        skipped++;
        continue;
      }
      await tx.settlementEntry.create({
        data: {
          ...key,
          paymentId: p.id,
          amount,
          fee,
          tax,
          net,
          utr: row.utr,
          settledAt: new Date(row.settledAt),
        },
      });
      await tx.payment.update({
        where: { id: p.id },
        data: { gatewayFee: fee.add(tax), settledAt: new Date(row.settledAt) },
      });
      imported++;
    }
    await audit(tx, ctx, 'finance.reconciled', 'Settlement', source, { imported, skipped });
    return { imported, skipped };
  });
}
export async function syncSettlements(ctx: TenantContext, from: string, to: string) {
  authorize(ctx, 'finance.refund');
  const rows: z.infer<typeof settlementRow>[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 100; page++) {
    const result = await cashfree.settlementRecon(from, to, cursor);
    assert(
      Array.isArray(result.data),
      502,
      'INVALID_GATEWAY_RESPONSE',
      'Cashfree did not return a settlement ledger.',
    );
    for (const r of result.data) {
      const event = r.event_details || r,
        order = r.order_details || r,
        settlement = r.settlement_details || r,
        paymentDetails = r.payment_details || r;
      if (event.event_type !== 'PAYMENT' || event.event_status !== 'SUCCESS') continue;
      const gatewayPaymentId = String(paymentDetails.cf_payment_id);
      const payment = await db.payment.findFirst({
        where: {
          organizationId: ctx.organizationId,
          gatewayPaymentId,
          gatewayOrderId: String(order.order_id),
        },
      });
      if (!payment) continue;
      rows.push(
        settlementRow.parse({
          gatewayOrderId: order.order_id,
          gatewayPaymentId,
          gatewaySettlementId: String(settlement.cf_settlement_id),
          amount: event.event_amount,
          fee: event.event_service_charge,
          tax: event.event_service_tax,
          net: event.event_settlement_amount,
          settledAt: new Date(settlement.settlement_date).toISOString(),
          utr: settlement.settlement_utr || settlement.transfer_utr,
        }),
      );
    }
    const next = result.cursor || result.pagination?.cursor;
    if (!next || next === cursor) break;
    cursor = next;
  }
  return importSettlements(ctx, rows, 'CASHFREE');
}
