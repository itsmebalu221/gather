import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
export async function ticketPdf(ticket: any): Promise<Buffer> {
  const pdf = new PDFDocument({ size: 'A5', margin: 36 }),
    chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    pdf.on('data', (b) => chunks.push(b));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
  });
  const r = ticket.registration;
  pdf.fontSize(28).fillColor('#234b3c').text('gather.').moveDown();
  pdf.fontSize(20).fillColor('#18231e').text(r.event.title).moveDown();
  pdf
    .fontSize(11)
    .text(r.event.startAt.toLocaleString('en-IN', { timeZone: r.event.timezone }))
    .text(r.event.venue?.name || 'Online event')
    .moveDown()
    .text(`Attendee: ${r.attendee.name}`)
    .text(`Ticket: ${r.booking.ticketType.name}`)
    .text(`Booking: ${r.booking.reference}`)
    .text(`Status: ${ticket.status}`)
    .moveDown();
  pdf.image(await QRCode.toBuffer(ticket.reference, { width: 180, margin: 1 }), { width: 150 });
  pdf.moveDown().fontSize(9).text('Present this code at the entrance. Valid for one check-in.');
  pdf.end();
  return result;
}
