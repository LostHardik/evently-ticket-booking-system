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

export function registerEventRoutes(application: Express, database: PrismaClient): void {
  application.get('/api/events', async (_request, response, next) => {
    try {
      const events = await database.event.findMany({
        where: { dateTime: { gt: new Date() } },
        orderBy: [{ dateTime: 'asc' }, { id: 'asc' }],
      })
      response.json({ events: events.map(publicEvent) })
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
}
