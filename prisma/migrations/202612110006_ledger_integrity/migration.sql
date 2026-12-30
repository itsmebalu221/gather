ALTER TABLE "EventView" ADD CONSTRAINT "EventView_eventId_organizationId_fkey" FOREIGN KEY ("eventId","organizationId") REFERENCES "Event"("id","organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "payment_attempt_positive" CHECK (amount > 0);
ALTER TABLE "SettlementEntry" ADD CONSTRAINT "settlement_balanced" CHECK (amount > 0 AND fee >= 0 AND tax >= 0 AND net >= 0 AND amount - fee - tax = net);
ALTER TABLE "Invoice" ADD CONSTRAINT "invoice_balanced" CHECK (subtotal >= 0 AND tax >= 0 AND total > 0 AND subtotal + tax = total);
ALTER TABLE "TicketType" ADD CONSTRAINT "ticket_limits_positive" CHECK ("perAttendeeLimit" > 0 AND "perAccountLimit" > 0);
