import type { Express } from 'express'
import { Prisma, type Event, type PrismaClient } from '@prisma/client'
import { authenticate, requireAdmin } from '../auth/middleware.js'

const maxInteger = 2_147_483_647
type EventFields = Pick<Event, 'eventCode' | 'name' | 'venue' | 'category' | 'dateTime' | 'ticketPrice'>

function validDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  const [year, month, day, hour, minute, second] = [date.getUTCFullYear(), date.getUTCMonth() + 1,
    date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()]
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})/.exec(value)!
  if ([year, month, day, hour, minute, second].some((part, index) => part !== Number(match[index + 1]))) return null
  return date
}

function details(body: unknown, creating: boolean): (EventFields & { availableSeats?: number }) | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const values = body as Record<string, unknown>
  const allowed = ['eventCode', 'name', 'venue', 'category', 'dateTime', 'ticketPrice', ...(creating ? ['availableSeats'] : [])]
  if (Object.keys(values).some(key => !allowed.includes(key))) return null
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
    dateTime, ticketPrice: paise, ...(creating ? { availableSeats: values.availableSeats as number } : {}) }
}

function publicEvent(event: Event) {
  return { id: event.id, eventCode: event.eventCode, name: event.name, venue: event.venue,
    category: event.category, dateTime: event.dateTime.toISOString(), ticketPrice: event.ticketPrice / 100,
    availableSeats: event.availableSeats }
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
  const events = await database.event.findMany({ where, orderBy: [{ dateTime: 'asc' }, { id: 'asc' }] })
  return { events: events.map(publicEvent) }
}

export function registerEventRoutes(application: Express, database: PrismaClient): void {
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
      const event = await database.event.update({ where: { id: request.params.id }, data })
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
      await database.event.delete({ where: { id: request.params.id } })
      response.status(204).send()
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003') {
          response.status(409).json({ error: { code: 'EVENT_HAS_BOOKINGS', message: 'Event has bookings and cannot be deleted.' } })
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

  application.post('/api/events/:id/book', authenticate(database), async (request, response, next) => {
    const tickets = request.body?.tickets as number
    try {
      const result = await database.$transaction(async transaction => {
        const event = await transaction.event.findUniqueOrThrow({ where: { id: request.params.id } })
        const changed = await transaction.event.updateMany({
          where: { id: event.id, availableSeats: { gte: tickets }, dateTime: { gt: new Date() },
            ticketPrice: event.ticketPrice },
          data: { availableSeats: { decrement: tickets } },
        })
        if (changed.count !== 1) throw new Error('Event is unavailable')
        const booking = await transaction.booking.create({ data: { userId: request.authenticatedUser!.id,
          eventId: event.id, ticketQuantity: tickets, totalPrice: event.ticketPrice * tickets } })
        return { booking, eventName: event.name }
      })
      response.status(201).json({ booking: { id: result.booking.id, userId: result.booking.userId,
        eventId: result.booking.eventId, eventName: result.eventName, tickets: result.booking.ticketQuantity,
        totalPrice: result.booking.totalPrice / 100, bookedAt: result.booking.bookedAt.toISOString(),
        status: result.booking.status.toLowerCase() } })
    } catch (error) {
      next(error)
    }
  })
}
