ALTER TABLE "Event"
  ADD CONSTRAINT "Event_ticketPrice_nonnegative" CHECK ("ticketPrice" >= 0),
  ADD CONSTRAINT "Event_availableSeats_nonnegative" CHECK ("availableSeats" >= 0);

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_ticketQuantity_positive" CHECK ("ticketQuantity" > 0),
  ADD CONSTRAINT "Booking_totalPrice_nonnegative" CHECK ("totalPrice" >= 0);
