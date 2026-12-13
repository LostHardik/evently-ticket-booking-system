import type { Express } from 'express'
import { Prisma, type Event, type PrismaClient } from '@prisma/client'
import { authenticate, requireAdmin } from '../auth/middleware.js'

const maxInteger = 2_147_483_647
class EventStartedDuringBooking extends Error {}
class EventStartedDuringSeatAddition extends Error {}
type EventFields = Pick<Event, 'eventCode' | 'name' | 'venue' | 'category' | 'dateTime' | 'ticketPrice'>
  & { coverImage?: string | null }

function isCoverImage(value: unknown): value is string {
  const prefix = 'data:image/webp;base64,'
  if (typeof value !== 'string' || !value.startsWith(prefix)) return false
  const encoded = value.slice(prefix.length)
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length < 30 || bytes.length > 64 * 1024 || bytes.toString('base64') !== encoded) return false
  // Only accept a single WebP frame, as produced by the cover editor.
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) !== bytes.length - 8
    || bytes.toString('latin1', 8, 12) !== 'WEBP') return false
  let offset = 12
  // Edge includes a colour profile before the frame. WebP chunks are padded to even lengths.
  if (bytes.toString('latin1', offset, offset + 4) === 'VP8X') {
    if (bytes.readUInt32LE(16) !== 10 || bytes[20] !== 0x20) return false
    if (bytes.length < 38 || bytes.toString('latin1', 30, 34) !== 'ICCP') return false
    const profileSize = bytes.readUInt32LE(34)
    offset = 38 + profileSize + profileSize % 2
  }
  if (offset + 18 > bytes.length) return false
  const size = bytes.readUInt32LE(offset + 4)
  if (offset + 8 + size + size % 2 !== bytes.length) return false
  const format = bytes.toString('latin1', offset, offset + 4)
  return (format === 'VP8 ' && bytes.readUIntBE(offset + 11, 3) === 0x9d012a)
    || (format === 'VP8L' && bytes[offset + 8] === 0x2f)
}

function validDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  // Reject impossible dates that JavaScript normalizes into the next month.
  return date.toISOString().slice(0, 19) === value.slice(0, 19) ? date : null
}

function details(body: unknown, creating: boolean): (EventFields & { availableSeats?: number }) | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const values = body as Record<string, unknown>
  const allowed = ['eventCode', 'name', 'venue', 'category', 'dateTime', 'ticketPrice', 'coverImage', ...(creating ? ['availableSeats'] : [])]
  if (Object.keys(values).some(key => !allowed.includes(key))) return null
  const coverImage = values.coverImage
  if (coverImage !== undefined && coverImage !== null && !isCoverImage(coverImage)) return null
  for (const field of ['eventCode', 'name', 'venue', 'category'] as const) {
    if (typeof values[field] !== 'string' || !values[field].trim()) return null
  }
  const dateTime = validDate(values.dateTime)
  const price = values.ticketPrice
  if (!dateTime || typeof price !== 'number' || !Number.isFinite(price) || price < 0
    || !/^\d+(?:\.\d{1,2})?$/.test(String(price))) return null
  const paise = Math.round(price * 100)
  if (paise > maxInteger) return null
  if (creating && (typeof values.availableSeats !== 'number' || !Number.isInteger(values.availableSeats)
    || values.availableSeats < 0 || values.availableSeats > maxInteger)) return null
  return { eventCode: (values.eventCode as string).trim().toUpperCase(), name: (values.name as string).trim(),
    venue: (values.venue as string).trim(), category: (values.category as string).trim(),
    dateTime, ticketPrice: paise, coverImage, ...(creating ? { availableSeats: values.availableSeats as number } : {}) }
}

function publicEvent(event: Event) {
  return { id: event.id, eventCode: event.eventCode, name: event.name, venue: event.venue,
    category: event.category, dateTime: event.dateTime.toISOString(), ticketPrice: event.ticketPrice / 100,
    availableSeats: event.availableSeats, ...(event.coverImage && { coverImage: event.coverImage }) }
}

function single(query: Record<string, unknown>, keys: string[]): string | null | undefined {
  const present = keys.filter(key => Object.hasOwn(query, key))
  if (present.length > 1) return null
  if (!present.length) return undefined
  const value = query[present[0]]
  return typeof value === 'string' ? value.trim() : null
}

function dateFilter(value: string | undefined): Date | null | undefined {
  if (value === undefined || value === '') return undefined
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null
}

function priceFilter(value: string | undefined): number | null | undefined {
  if (value === undefined || value === '') return undefined
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null
  const paise = Math.round(Number(value) * 100)
  return Number.isFinite(paise) && paise <= maxInteger ? paise : null
}

function searchWhere(query: Record<string, unknown>, now: Date): Prisma.EventWhereInput | string {
  const name = single(query, ['name', 'search'])
  const venue = single(query, ['venue'])
  const category = single(query, ['category'])
  const fromText = single(query, ['fromDate', 'startDate'])
  const toText = single(query, ['toDate', 'endDate'])
  const minText = single(query, ['minPrice'])
  const maxText = single(query, ['maxPrice'])
  if ([name, venue, category, fromText, toText, minText, maxText].some(value => value === null)) {
    return 'Each filter must have one string value.'
  }
  const fromDate = dateFilter(fromText as string | undefined)
  const toDate = dateFilter(toText as string | undefined)
  const minPrice = priceFilter(minText as string | undefined)
  const maxPrice = priceFilter(maxText as string | undefined)
  if (fromDate === null || toDate === null) return 'Dates must be valid UTC dates in YYYY-MM-DD format.'
  if (minPrice === null || maxPrice === null) return 'Prices must be non-negative INR values with at most two decimal places.'
  if (fromDate && toDate && fromDate > toDate) return 'End date must be on or after start date.'
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) return 'Maximum price must be at least the minimum price.'

  const where: Prisma.EventWhereInput = {
    dateTime: { ...(fromDate && fromDate > now ? { gte: fromDate } : { gt: now }),
      ...(toDate ? { lt: new Date(toDate.getTime() + 86_400_000) } : {}) },
  }
  if (name) where.name = { contains: name, mode: 'insensitive' }
  if (venue) where.venue = { contains: venue, mode: 'insensitive' }
  if (category) where.category = category
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.ticketPrice = { ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}) }
  }
  return where
}

async function listEvents(database: PrismaClient, where: Prisma.EventWhereInput) {
  const events = await database.event.findMany({ where: { ...where, deletedAt: null }, orderBy: [{ dateTime: 'asc' }, { id: 'asc' }] })
  return { events: events.map(publicEvent) }
}

function positiveQuantity(body: unknown, field: 'tickets' | 'seats'): number | null {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1) return null
  const quantity = (body as Record<string, unknown>)[field]
  return typeof quantity === 'number' && Number.isInteger(quantity) && quantity >= 1 && quantity <= maxInteger
    ? quantity : null
}

async function deleteEvent(database: PrismaClient, id: string): Promise<boolean> {
  const where = { id, deletedAt: null }
  try {
    await database.event.delete({ where })
    return true
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error
    if (error.code === 'P2025') return false
    if (error.code !== 'P2003') throw error
    // A booking references this event. Preserve the row for history and cancellation.
    const hidden = await database.event.updateMany({ where, data: { deletedAt: new Date() } })
    return hidden.count === 1
  }
}

export function registerEventRoutes(application: Express, database: PrismaClient): void {
  application.get('/api/admin/events', authenticate(database), requireAdmin, async (_request, response, next) => {
    try { response.json(await listEvents(database, {})) } catch (error) { next(error) }
  })

  application.get('/api/events', authenticate(database), async (_request, response, next) => {
    try {
      response.json(await listEvents(database, { dateTime: { gt: new Date() } }))
    } catch (error) {
      next(error)
    }
  })

  application.get('/api/events/search', authenticate(database), async (request, response, next) => {
    const where = searchWhere(request.query, new Date())
    if (typeof where === 'string') {
      response.status(400).json({ error: { code: 'INVALID_FILTER', message: where } })
      return
    }
    try {
      response.json(await listEvents(database, where))
    } catch (error) {
      next(error)
    }
  })

  application.get('/api/events/:id', authenticate(database), async (request, response, next) => {
    try {
      const event = await database.event.findFirst({ where: { id: request.params.id, deletedAt: null } })
      if (!event) {
        response.status(404).json({ error: { code: 'EVENT_NOT_FOUND', message: 'Event not found.' } })
        return
      }
      response.json({ event: publicEvent(event) })
    } catch (error) { next(error) }
  })

  application.post('/api/events', authenticate(database), requireAdmin, async (request, response, next) => {
    const data = details(request.body, true)
    if (!data || data.availableSeats === undefined) {
      response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Invalid event details.' } })
      return
    }
    try {
      const event = await database.event.create({ data: { ...data, availableSeats: data.availableSeats } })
      response.status(201).json({ event: publicEvent(event) })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        response.status(409).json({ error: { code: 'DUPLICATE_CODE', message: 'Event code is already in use.' } })
        return
      }
      next(error)
    }
  })

  application.put('/api/events/:id', authenticate(database), requireAdmin, async (request, response, next) => {
    const data = details(request.body, false)
    if (!data) {
      response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Invalid event details.' } })
      return
    }
    try {
      const event = await database.event.update({ where: { id: request.params.id, deletedAt: null }, data })
      response.json({ event: publicEvent(event) })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          response.status(409).json({ error: { code: 'DUPLICATE_CODE', message: 'Event code is already in use.' } })
          return
        }
        if (error.code === 'P2025') {
          response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Event not found.' } })
          return
        }
      }
      next(error)
    }
  })

  application.delete('/api/events/:id', authenticate(database), requireAdmin, async (request, response, next) => {
    try {
      if (await deleteEvent(database, request.params.id)) response.status(204).send()
      else response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Event not found.' } })
    } catch (error) {
      next(error)
    }
  })

  application.post('/api/events/:id/book', authenticate(database), async (request, response, next) => {
    const tickets = positiveQuantity(request.body, 'tickets')
    if (tickets === null) {
      response.status(400).json({ error: { code: 'INVALID_TICKETS', message: 'Tickets must be a positive whole number.' } })
      return
    }
    try {
      const result = await database.$transaction(async transaction => {
        const event = await transaction.event.findUnique({ where: { id: request.params.id } })
        if (!event || event.deletedAt) return { kind: 'missing' } as const
        if (event.dateTime <= new Date()) return { kind: 'started' } as const
        if (event.availableSeats < tickets) return { kind: 'seats' } as const
        if (event.ticketPrice > 0 && tickets > Math.floor(maxInteger / event.ticketPrice)) {
          return { kind: 'overflow' } as const
        }
        const changed = await transaction.event.updateMany({
          where: { id: event.id, deletedAt: null, availableSeats: { gte: tickets }, dateTime: { gt: new Date() },
            ticketPrice: event.ticketPrice },
          data: { availableSeats: { decrement: tickets } },
        })
        if (changed.count !== 1) return { kind: 'changed' } as const
        if (event.dateTime <= new Date()) throw new EventStartedDuringBooking()
        const booking = await transaction.booking.create({ data: { userId: request.authenticatedUser!.id,
          eventId: event.id, ticketQuantity: tickets, totalPrice: event.ticketPrice * tickets } })
        return { kind: 'booked', booking, eventName: event.name } as const
      })
      if (result.kind !== 'booked') {
        const errors = {
          missing: [404, 'EVENT_NOT_FOUND', 'Event not found.'],
          started: [409, 'EVENT_STARTED', 'Event has already started.'],
          seats: [409, 'INSUFFICIENT_SEATS', 'Not enough seats are available.'],
          overflow: [400, 'PRICE_OVERFLOW', 'Booking total exceeds the supported price range.'],
          changed: [409, 'BOOKING_CONFLICT', 'Event availability or price changed. Please retry.'],
        } as const
        const [status, code, message] = errors[result.kind]
        response.status(status).json({ error: { code, message } })
        return
      }
      response.status(201).json({ booking: { id: result.booking.id, userId: result.booking.userId,
        eventId: result.booking.eventId, eventName: result.eventName, tickets: result.booking.ticketQuantity,
        totalPrice: result.booking.totalPrice / 100, bookedAt: result.booking.bookedAt.toISOString(),
        status: result.booking.status.toLowerCase() } })
    } catch (error) {
      if (error instanceof EventStartedDuringBooking) {
        response.status(409).json({ error: { code: 'EVENT_STARTED', message: 'Event has already started.' } })
        return
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        response.status(409).json({ error: { code: 'BOOKING_CONFLICT', message: 'Booking conflicted with another change. Please retry.' } })
        return
      }
      next(error)
    }
  })

  application.post('/api/events/:id/add-seats', authenticate(database), requireAdmin, async (request, response, next) => {
    const seats = positiveQuantity(request.body, 'seats')
    if (seats === null) {
      response.status(400).json({ error: { code: 'INVALID_SEATS', message: 'Seats must be a positive whole number.' } })
      return
    }
    try {
      const result = await database.$transaction(async transaction => {
        const changed = await transaction.event.updateMany({
          where: { id: request.params.id, deletedAt: null, dateTime: { gt: new Date() },
            availableSeats: { lte: maxInteger - seats } },
          data: { availableSeats: { increment: seats } },
        })
        const event = await transaction.event.findUnique({ where: { id: request.params.id } })
        if (!event || event.deletedAt) return { kind: 'missing' } as const
        if (changed.count !== 1) return { kind: event.dateTime <= new Date() ? 'started' : 'limit' } as const
        if (event.dateTime <= new Date()) throw new EventStartedDuringSeatAddition()
        return { kind: 'added', event } as const
      })
      if (result.kind !== 'added') {
        const errors = {
          missing: [404, 'EVENT_NOT_FOUND', 'Event not found.'],
          started: [409, 'EVENT_STARTED', 'Event has already started.'],
          limit: [409, 'INVENTORY_LIMIT', 'Seat inventory would exceed the supported range.'],
        } as const
        const [status, code, message] = errors[result.kind]
        response.status(status).json({ error: { code, message } })
        return
      }
      response.json({ event: publicEvent(result.event) })
    } catch (error) {
      if (error instanceof EventStartedDuringSeatAddition) {
        response.status(409).json({ error: { code: 'EVENT_STARTED', message: 'Event has already started.' } })
        return
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        response.status(409).json({ error: { code: 'INVENTORY_CONFLICT', message: 'Seat inventory changed. Please retry.' } })
        return
      }
      next(error)
    }
  })
}
