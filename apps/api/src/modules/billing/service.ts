import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { Tx } from '../../core/db.js';
import { db, transaction } from '../../core/db.js';
import PDFDocument from 'pdfkit';
export const billingProfileSchema = z.object({
  legalName: z.string().max(180).default(''),
  address: z.string().max(1000).default(''),
  taxId: z.string().max(40).default(''),
  taxLabel: z.string().max(40).default('Tax'),
  taxRate: z
    .string()
    .regex(/^\d{1,2}(\.\d{1,2})?$/)
    .refine((v) => new Prisma.Decimal(v).lte(99))
    .default('0'),
  invoicePrefix: z
    .string()
    .regex(/^[A-Z0-9-]{1,12}$/)
    .default('GTH'),
});
export async function ensureInvoice(tx: Tx, kind: 'EVENT' | 'SUBSCRIPTION', sourceId: string) {
  const sourceKey = `${kind}:${sourceId}`;
  const previous = await tx.invoice.findUnique({ where: { sourceId: sourceKey } });
  if (previous) return previous;
  let organizationId: string,
    total: Prisma.Decimal,
    currency: string,
    seller: any,
    buyer: any,
    title: string;
  if (kind === 'EVENT') {
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: sourceId },
      include: {
        booking: {
          include: { user: true, event: { include: { organization: true } }, ticketType: true },
        },
      },
    });
    organizationId = payment.organizationId;
    total = payment.amount;
    currency = payment.currency;
    const org = payment.booking.event.organization;
    const profile = billingProfileSchema.parse(org.billingProfile);
    seller = {
      ...profile,
      legalName: profile.legalName || org.name,
      address: profile.address || org.address || '',
      email: org.contactEmail,
    };
    buyer = { name: payment.booking.user.name, email: payment.booking.user.email };
    title = `${payment.booking.event.title} - ${payment.booking.ticketType.name} (${payment.booking.quantity} guests)`;
  } else {
    const bill = await tx.subscriptionInvoice.findUniqueOrThrow({
      where: { id: sourceId },
      include: { subscription: { include: { organization: true } } },
    });
    organizationId = bill.organizationId;
    total = bill.amount;
    currency = bill.currency;
    const setting = await tx.platformSetting.findUnique({ where: { key: 'billingProfile' } });
    const profile = billingProfileSchema.parse(setting?.value || {});
    seller = {
      ...profile,
      legalName: profile.legalName || 'Gather',
      email: process.env.PLATFORM_BILLING_EMAIL || '',
    };
    buyer = {
      name: bill.subscription.organization.name,
      email: bill.subscription.organization.contactEmail,
      address: bill.subscription.organization.address || '',
    };
    const plan = await tx.subscriptionPlan.findUniqueOrThrow({ where: { id: bill.planId } });
    title = `Gather ${plan.name} - ${bill.interval.toLowerCase()} subscription`;
  }
  const counter = await tx.invoiceCounter.upsert({
    where: { organizationId: kind === 'SUBSCRIPTION' ? 'platform' : organizationId },
    create: { organizationId: kind === 'SUBSCRIPTION' ? 'platform' : organizationId, next: 2 },
    update: { next: { increment: 1 } },
  });
  const sequence = counter.next - 1;
  const subtotal = total
    .div(new Prisma.Decimal(1).add(new Prisma.Decimal(seller.taxRate).div(100)))
    .toDecimalPlaces(2);
  const tax = total.sub(subtotal);
  return tx.invoice.create({
    data: {
      organizationId,
      sourceId: sourceKey,
      kind,
      number: `${seller.invoicePrefix}/${kind === 'SUBSCRIPTION' ? 'SUB' : 'EVT'}/${new Date().getUTCFullYear()}/${String(sequence).padStart(6, '0')}`,
      subtotal,
      tax,
      total,
      currency,
      seller,
      buyer,
      lines: [{ description: title, amount: total.toFixed(2) }],
    },
  });
}
export async function getInvoice(kind: 'EVENT' | 'SUBSCRIPTION', sourceId: string) {
  return transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${kind}:${sourceId}`}))`;
    return ensureInvoice(tx, kind, sourceId);
  });
}
export function invoicePdf(invoice: any): Promise<Buffer> {
  const pdf = new PDFDocument({ size: 'A4', margin: 48 }),
    parts: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    pdf.on('data', (b) => parts.push(b));
    pdf.on('end', () => resolve(Buffer.concat(parts)));
    pdf.on('error', reject);
  });
  pdf.fontSize(27).fillColor('#244e40').text('gather.');
  pdf
    .moveDown()
    .fontSize(20)
    .fillColor('#223328')
    .text('Invoice')
    .fontSize(11)
    .text(invoice.number)
    .text(invoice.createdAt.toISOString().slice(0, 10));
  pdf
    .moveDown()
    .fontSize(12)
    .text(invoice.seller.legalName)
    .fontSize(10)
    .text(invoice.seller.address || '')
    .text(invoice.seller.email || '');
  if (invoice.seller.taxId) pdf.text(`Tax registration: ${invoice.seller.taxId}`);
  pdf
    .moveDown()
    .fontSize(12)
    .text('Bill to')
    .fontSize(10)
    .text(invoice.buyer.name)
    .text(invoice.buyer.email)
    .text(invoice.buyer.address || '');
  pdf.moveDown(2);
  for (const line of invoice.lines)
    pdf
      .text(line.description)
      .text(`${invoice.currency} ${line.amount}`, { align: 'right' })
      .moveDown();
  pdf
    .moveDown()
    .text(`Subtotal: ${invoice.currency} ${invoice.subtotal.toFixed(2)}`, { align: 'right' })
    .text(
      `${invoice.seller.taxLabel} included (${invoice.seller.taxRate}%): ${invoice.currency} ${invoice.tax.toFixed(2)}`,
      { align: 'right' },
    )
    .fontSize(14)
    .text(`Total paid: ${invoice.currency} ${invoice.total.toFixed(2)}`, { align: 'right' });
  pdf
    .moveDown(2)
    .fontSize(9)
    .text(
      'Issued from a verified payment. Seller details and tax settings are captured at issue time. Contact the seller for corrections or credit notes.',
    );
  pdf.end();
  return result;
}
