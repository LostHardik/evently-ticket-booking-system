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

export interface BookingRecord extends Omit<BookingConfirmation, 'status'> {
  eventId: string
  eventCategory?: string
  eventVenue: string
  eventDateTime: string
  unitPrice: number
  createdAt: string
  status: 'confirmed' | 'cancelled'
}

export type BookingHistoryState =
  | { status: 'not-connected' }
  | { status: 'loading' }
  | { status: 'error', message: string, onRetry?: () => void }
  | { status: 'available', bookings: readonly BookingRecord[] }

export interface CancellationRequest { bookingId: string }
export type CancellationFailureReason = 'AUTH_REQUIRED' | 'BOOKING_NOT_FOUND' | 'NOT_PERMITTED' | 'ALREADY_CANCELLED' | 'EVENT_STARTED' | 'REQUEST_FAILED'
export type CancellationResponse =
  | { ok: true, booking: BookingRecord }
  | { ok: false, reason: CancellationFailureReason, message?: string }
export type CancelBooking = (request: CancellationRequest) => Promise<CancellationResponse>
