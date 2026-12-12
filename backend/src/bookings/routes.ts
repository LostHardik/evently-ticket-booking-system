import type { Express } from 'express'
import { Prisma, type PrismaClient } from '@prisma/client'
import { authenticate } from '../auth/middleware.js'

const bookingFields = {
  id: true, eventId: true, ticketQuantity: true, totalPrice: true, bookedAt: true, status: true,
  event: { select: { name: true, venue: true, category: true, dateTime: true } },
} as const
const maxInteger = 2_147_483_647
class EventStartedDuringCancellation extends Error {}

type BookingWithEvent = Prisma.BookingGetPayload<{ select: typeof bookingFields }>

function bookingRecord(booking: BookingWithEvent) {
  return { id: booking.id, eventId: booking.eventId, eventName: booking.event.name,
    eventVenue: booking.event.venue, eventCategory: booking.event.category,
    eventDateTime: booking.event.dateTime.toISOString(), tickets: booking.ticketQuantity,
    unitPrice: booking.totalPrice / booking.ticketQuantity / 100, totalPrice: booking.totalPrice / 100,
    createdAt: booking.bookedAt.toISOString(), status: booking.status.toLowerCase() }
}

export function registerBookingRoutes(application: Express, database: PrismaClient): void {
  application.get('/api/bookings/me', authenticate(database), async (request, response, next) => {
    try {
      const bookings = await database.booking.findMany({ where: { userId: request.authenticatedUser!.id },
        select: bookingFields, orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }] })
      response.json({ bookings: bookings.map(bookingRecord) })
    } catch (error) {
      next(error)
    }
  })

  application.post('/api/bookings/:id/cancel', authenticate(database), async (request, response, next) => {
    try {
      const result = await database.$transaction(async transaction => {
        const original = await transaction.booking.findUnique({ where: { id: request.params.id },
          select: { userId: true, eventId: true, ticketQuantity: true, status: true,
            event: { select: { dateTime: true } } } })
        if (!original) return { kind: 'missing' } as const
        if (original.userId !== request.authenticatedUser!.id) return { kind: 'forbidden' } as const
        if (original.status !== 'CONFIRMED') return { kind: 'cancelled' } as const
        if (original.event.dateTime <= new Date()) return { kind: 'started' } as const

        // Lock the event before changing its booking, matching the booking route's lock order.
        const locked = await transaction.event.updateMany({ where: { id: original.eventId,
          dateTime: { gt: new Date() }, availableSeats: { lte: maxInteger - original.ticketQuantity } },
        data: { availableSeats: { increment: 0 } } })
        if (locked.count !== 1) {
          const event = await transaction.event.findUnique({ where: { id: original.eventId } })
          return { kind: event && event.dateTime <= new Date() ? 'started' : 'inventory' } as const
        }
        const currentEvent = await transaction.event.findUniqueOrThrow({ where: { id: original.eventId } })
        if (currentEvent.dateTime <= new Date()) throw new EventStartedDuringCancellation()

        const changed = await transaction.booking.updateMany({ where: { id: request.params.id,
          userId: request.authenticatedUser!.id, status: 'CONFIRMED' }, data: { status: 'CANCELLED' } })
        if (changed.count !== 1) return { kind: 'cancelled' } as const
        await transaction.event.update({ where: { id: original.eventId },
          data: { availableSeats: { increment: original.ticketQuantity } } })
        const booking = await transaction.booking.findUniqueOrThrow({ where: { id: request.params.id },
          select: bookingFields })
        return { kind: 'cancelled-now', booking } as const
      })
      if (result.kind !== 'cancelled-now') {
        const errors = {
          missing: [404, 'BOOKING_NOT_FOUND', 'Booking not found.'],
          forbidden: [403, 'NOT_PERMITTED', 'You cannot cancel this booking.'],
          cancelled: [409, 'ALREADY_CANCELLED', 'Booking is already cancelled.'],
          started: [409, 'EVENT_STARTED', 'Event has already started.'],
          inventory: [409, 'CANCELLATION_CONFLICT', 'Seat inventory changed. Please retry.'],
        } as const
        const [status, code, message] = errors[result.kind]
        response.status(status).json({ error: { code, message } })
        return
      }
      response.json({ booking: bookingRecord(result.booking) })
    } catch (error) {
      if (error instanceof EventStartedDuringCancellation) {
        response.status(409).json({ error: { code: 'EVENT_STARTED', message: 'Event has already started.' } })
        return
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        response.status(409).json({ error: { code: 'CANCELLATION_CONFLICT', message: 'Cancellation conflicted with another change. Please retry.' } })
        return
      }
      next(error)
    }
  })
}
