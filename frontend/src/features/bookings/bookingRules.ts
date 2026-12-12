import type { BookingRecord } from './booking.types'

export type BookingFilter = 'all' | 'upcoming' | 'past' | 'cancelled'

export function canCancelBooking(booking: BookingRecord, now: Date): boolean {
  return booking.status === 'confirmed' && new Date(booking.eventDateTime).getTime() > now.getTime()
}

export function filterBookings(bookings: readonly BookingRecord[], filter: BookingFilter, now: Date): BookingRecord[] {
  return bookings.filter(booking => {
    if (filter === 'all') return true
    if (filter === 'cancelled') return booking.status === 'cancelled'
    if (booking.status !== 'confirmed') return false
    const started = new Date(booking.eventDateTime).getTime() <= now.getTime()
    return filter === 'past' ? started : !started
  })
}
