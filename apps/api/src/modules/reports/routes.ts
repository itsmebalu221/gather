import { getInvoice, invoicePdf } from '../billing/service.js';
import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { db } from '../../core/db.js';
import { assert, param } from '../../core/http.js';
import { audit, permit, TenantRepository } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
import { financeSummary, workspaceDashboard } from '../analytics/service.js';
import type { Response } from 'express';
function startPdf(res: Response, name: string, title: string) {
  const pdf = new PDFDocument({ size: 'A4', margin: 45 });
  res.type('application/pdf').attachment(name);
  pdf.pipe(res);
  pdf.fontSize(27).fillColor('#244e40').text('gather.');
  pdf.moveDown().fontSize(19).fillColor('#223328').text(title);
  pdf.moveDown().fontSize(10).fillColor('#778575').text(`Generated ${new Date().toISOString()}`);
  pdf.moveDown();
  return pdf;
}
export const reportRouter = Router({ mergeParams: true });
reportRouter.get('/reports/finance.pdf', permit('finance.view'), async (req, res) => {
  await feature(req.tenant!.organizationId, 'exports');
  const data = await financeSummary(req.tenant!.organizationId);
  await audit(db, req.tenant!, 'report.exported', 'Report', 'finance');
  const pdf = startPdf(res, 'finance-report.pdf', 'Event finance report');
  for (const [label, value] of Object.entries({
    Gross: data.gross,
    Net: data.net,
    Refunds: data.refunds,
    'Gateway fees (recorded)': data.fees,
    'Settlements (recorded)': data.settled,
    Pending: data.pending,
  }))
    pdf.fontSize(12).text(`${label}: INR ${value}`).moveDown(0.5);
  pdf
    .moveDown()
    .fontSize(9)
    .text(`${data.scope}. All amounts in INR. Subscription revenue excluded.`);
  for (const p of data.payments) {
    pdf
      .moveDown()
      .text(`${p.booking.reference} | ${p.booking.event.title}`)
      .text(`${p.status} | INR ${p.amount.toFixed(2)} | ${p.createdAt.toISOString()}`);
  }
  pdf.end();
});
reportRouter.get('/reports/analytics.pdf', permit('analytics.view'), async (req, res) => {
  await feature(req.tenant!.organizationId, 'exports');
  await feature(req.tenant!.organizationId, 'analytics');
  const data = await workspaceDashboard(req.tenant!);
  await audit(db, req.tenant!, 'report.exported', 'Report', 'analytics');
  const pdf = startPdf(res, 'analytics-report.pdf', 'Event performance report');
  pdf
    .text(`Events: ${data.stats.totalEvents}`)
    .text(`Confirmed registrations: ${data.stats.registrations ?? 'Restricted'}`)
    .text(`Check-ins: ${data.stats.checkins}`)
    .moveDown();
  for (const e of data.performance)
    pdf.text(`${e.title}: ${e.registrations} / ${e.capacity} places`).moveDown(0.5);
  pdf.end();
});
reportRouter.get('/payments/:id/invoice', permit('finance.view'), async (req, res) => {
  const p = await new TenantRepository(req.tenant!).payment(param(req, 'id'));
  assert(
    ['SUCCESS', 'REFUNDED'].includes(p.status),
    409,
    'PAYMENT_UNCONFIRMED',
    'An invoice is available after payment confirmation.',
  );
  const invoice = await getInvoice('EVENT', p.id);
  res
    .type('application/pdf')
    .attachment(`${invoice.number.replaceAll('/', '-')}.pdf`)
    .send(await invoicePdf(invoice));
});
export const attendeeInvoiceRouter = Router();
attendeeInvoiceRouter.get('/payments/:id/invoice', async (req, res) => {
  const p = await db.payment.findFirst({
    where: { id: param(req, 'id'), booking: { userId: req.user!.id } },
    include: { booking: { include: { event: { include: { organization: true } } } } },
  });
  assert(p, 404, 'NOT_FOUND', 'Payment not found.');
  assert(
    ['SUCCESS', 'REFUNDED'].includes(p.status),
    409,
    'PAYMENT_UNCONFIRMED',
    'An invoice is available after payment confirmation.',
  );
  const invoice = await getInvoice('EVENT', p.id);
  res
    .type('application/pdf')
    .attachment(`${invoice.number.replaceAll('/', '-')}.pdf`)
    .send(await invoicePdf(invoice));
});
