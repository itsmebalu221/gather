ALTER TABLE "TicketType" ADD CONSTRAINT "TicketType_inventory_nonnegative" CHECK ("quantity" > 0 AND "reserved" >= 0 AND "sold" >= 0 AND "reserved" + "sold" <= "quantity");
ALTER TABLE "TicketType" ADD CONSTRAINT "TicketType_price_nonnegative" CHECK ("price" >= 0);
ALTER TABLE "TicketType" ADD CONSTRAINT "TicketType_purchase_bounds" CHECK ("minPurchase" >= 1 AND "maxPurchase" >= "minPurchase");
ALTER TABLE "Event" ADD CONSTRAINT "Event_valid_schedule" CHECK ("endAt" > "startAt" AND "capacity" > 0);
ALTER TABLE "EventSchedule" ADD CONSTRAINT "EventSchedule_valid_schedule" CHECK ("endAt" > "startAt");
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_valid_amount_quantity" CHECK ("quantity" > 0 AND "total" >= 0);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_valid_amount_fee" CHECK ("amount" > 0 AND "gatewayFee" >= 0);
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_positive_amount" CHECK ("amount" > 0);
ALTER TABLE "SubscriptionPlan" ADD CONSTRAINT "SubscriptionPlan_nonnegative_prices" CHECK ("monthlyPrice" >= 0 AND "yearlyPrice" >= 0);
