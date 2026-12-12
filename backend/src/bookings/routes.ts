import type { Express } from 'express'
import { Prisma, type PrismaClient } from '@prisma/client'
import { authenticate } from '../auth/middleware.js'

const bookingFields = {
  id: true, eventId: true, ticketQuantity: true, totalPrice: true, bookedAt: true, status: true,
  event: { select: { name: true, venue: true, category: true, dateTime: true } },
} as const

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
}
