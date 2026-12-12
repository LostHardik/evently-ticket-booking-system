export interface BookingRequest {
  eventId: string
  tickets: number
}

export interface BookingConfirmation {
  id: string
  eventName: string
  tickets: number
  totalPrice: number
  status: 'confirmed'
}

export type BookingFailureReason = 'AUTH_REQUIRED' | 'INSUFFICIENT_SEATS' | 'SOLD_OUT' | 'EVENT_STARTED' | 'EVENT_NOT_FOUND' | 'REQUEST_FAILED'

export type BookingResponse =
  | { ok: true, booking: BookingConfirmation }
  | { ok: false, reason: BookingFailureReason, availableSeats?: number }

export type SubmitBooking = (request: BookingRequest) => Promise<BookingResponse>
export type AuthStatus = 'unavailable' | 'signed-out' | 'authenticated'
