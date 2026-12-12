import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '../app.js'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.JWT_SECRET = randomBytes(48).toString('base64url')
process.env.JWT_EXPIRES_IN = '1h'
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Booking tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const competingDatabase = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const competingApplication = createApp(undefined, competingDatabase)
const prefix = `B6-${randomUUID()}`.toUpperCase()
const userIds: string[] = []
const eventIds: string[] = []
const tokenFor = (userId: string) => `Bearer ${jwt.sign({}, process.env.JWT_SECRET!,
  { algorithm: 'HS256', subject: userId, expiresIn: '1h' })}`

async function user() {
  const account = await database.user.create({ data: { name: 'B6 customer',
    email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash' } })
  userIds.push(account.id)
  return account
}

async function event(options: { seats?: number, price?: number, dateTime?: Date } = {}) {
  const created = await database.event.create({ data: { eventCode: `${prefix}-${randomUUID()}`.toUpperCase(),
    name: 'Test concert', venue: 'Test hall', category: 'Music',
    dateTime: options.dateTime ?? new Date('2100-01-01T12:00:00.000Z'),
    ticketPrice: options.price ?? 1234, availableSeats: options.seats ?? 5 } })
  eventIds.push(created.id)
  return created
}

const book = (eventId: string, token: string, body: Record<string, unknown>) => request(application)
  .post(`/api/events/${eventId}/book`).set('Authorization', token).send(body)

beforeAll(async () => {
  await database.$connect()
  await competingDatabase.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
})

afterAll(async () => {
  try {
    await database.booking.deleteMany({ where: { eventId: { in: eventIds } } })
    await database.event.deleteMany({ where: { id: { in: eventIds } } })
    await database.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await database.$disconnect()
    await competingDatabase.$disconnect()
  }
})

describe('POST /api/events/:id/book — successful booking', () => {
  it('stores the authenticated user, correct event, quantity, price snapshot, timestamp and CONFIRMED status', async () => {
    const account = await user()
    const concert = await event({ seats: 5, price: 1234 })
    const response = await book(concert.id, tokenFor(account.id), { tickets: 2 })
    expect(response.status).toBe(201)
    expect(response.body.booking).toMatchObject({ id: expect.any(String), userId: account.id,
      eventId: concert.id, eventName: 'Test concert', tickets: 2, totalPrice: 24.68,
      status: 'confirmed', bookedAt: expect.any(String) })
    expect(Number.isFinite(Date.parse(response.body.booking.bookedAt))).toBe(true)
    const stored = await database.booking.findUniqueOrThrow({ where: { id: response.body.booking.id } })
    expect(stored).toMatchObject({ userId: account.id, eventId: concert.id, ticketQuantity: 2,
      totalPrice: 2468, status: 'CONFIRMED' })
    expect(stored.bookedAt.toISOString()).toBe(response.body.booking.bookedAt)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(3)
  })

  it('books exactly the remaining seats and preserves the total after an event price change', async () => {
    const account = await user()
    const concert = await event({ seats: 3, price: 1001 })
    const response = await book(concert.id, tokenFor(account.id), { tickets: 3 })
    expect(response.status).toBe(201)
    expect(response.body.booking.totalPrice).toBe(30.03)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(0)
    await database.event.update({ where: { id: concert.id }, data: { ticketPrice: 2000 } })
    expect((await database.booking.findUniqueOrThrow({ where: { id: response.body.booking.id } })).totalPrice).toBe(3003)
  })
})

describe('POST /api/events/:id/book — rejected bookings', () => {
  it.each([
    [{}, 'missing'],
    [{ tickets: 0 }, 'zero'],
    [{ tickets: -1 }, 'negative'],
    [{ tickets: 1.5 }, 'fractional'],
    [{ tickets: '2' }, 'string'],
    [{ tickets: true }, 'boolean'],
    [{ tickets: 2_147_483_648 }, 'integer overflow'],
    [{ tickets: 1, userId: 'other-user' }, 'unsupported user ID'],
  ])('rejects %s (%s) without changing seats or creating a booking', async (body, _reason) => {
    const account = await user()
    const concert = await event({ seats: 3 })
    const response = await book(concert.id, tokenFor(account.id), body)
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('INVALID_TICKETS')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(3)
    expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
  })

  it('returns 404 when the event does not exist', async () => {
    const account = await user()
    const response = await book('missing-event', tokenFor(account.id), { tickets: 1 })
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND')
  })

  it.each([
    [{ dateTime: new Date('2020-01-01T12:00:00.000Z') }, 'past', 'EVENT_STARTED'],
    [{ seats: 0 }, 'sold out', 'INSUFFICIENT_SEATS'],
    [{ seats: 1 }, 'too few seats', 'INSUFFICIENT_SEATS'],
  ])('rejects %s (%s) without changing stored data', async (options, reason, code) => {
    const account = await user()
    const concert = await event(options)
    const before = (await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats
    const response = await book(concert.id, tokenFor(account.id), { tickets: reason === 'too few seats' ? 2 : 1 })
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe(code)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(before)
    expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
  })

  it('rejects an event starting exactly now', async () => {
    const account = await user()
    const now = new Date()
    const concert = await event({ dateTime: now })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    try {
      const response = await book(concert.id, tokenFor(account.id), { tickets: 1 })
      expect(response.status).toBe(409)
      expect(response.body.error.code).toBe('EVENT_STARTED')
      expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
      expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a total price that exceeds the database integer range', async () => {
    const account = await user()
    const concert = await event({ seats: 2, price: 2_147_483_647 })
    const response = await book(concert.id, tokenFor(account.id), { tickets: 2 })
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('PRICE_OVERFLOW')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(2)
    expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
  })

  it('requires authentication and ignores client-supplied price and status data', async () => {
    const account = await user()
    const concert = await event({ price: 1234 })
    expect((await request(application).post(`/api/events/${concert.id}/book`).send({ tickets: 1 })).status).toBe(401)
    const response = await book(concert.id, tokenFor(account.id), { tickets: 1, ticketPrice: 0,
      totalPrice: 0, status: 'CANCELLED', availableSeats: 999 })
    expect(response.status).toBe(400)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
    expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
  })
})

describe('POST /api/events/:id/book — transaction and concurrency', () => {
  it('allows exactly one of two customers to book the final seat', async () => {
    const [first, second] = await Promise.all([user(), user()])
    const concert = await event({ seats: 1 })
    const responses = await Promise.all([book(concert.id, tokenFor(first.id), { tickets: 1 }),
      request(competingApplication).post(`/api/events/${concert.id}/book`)
        .set('Authorization', tokenFor(second.id)).send({ tickets: 1 })])
    expect(responses.map(response => response.status).sort()).toEqual([201, 409])
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(0)
    const bookings = await database.booking.findMany({ where: { eventId: concert.id } })
    expect(bookings).toHaveLength(1)
    expect(bookings[0].ticketQuantity).toBe(1)
  })

  it('does not oversell when combined requests exceed inventory', async () => {
    const [first, second] = await Promise.all([user(), user()])
    const concert = await event({ seats: 3 })
    const responses = await Promise.all([book(concert.id, tokenFor(first.id), { tickets: 2 }),
      book(concert.id, tokenFor(second.id), { tickets: 2 })])
    expect(responses.map(response => response.status).sort()).toEqual([201, 409])
    const stored = await database.event.findUniqueOrThrow({ where: { id: concert.id } })
    const bookings = await database.booking.findMany({ where: { eventId: concert.id } })
    expect(stored.availableSeats).toBe(1)
    expect(bookings.reduce((sum, booking) => sum + booking.ticketQuantity, 0)).toBe(2)
  })

  it('permits concurrent bookings when enough seats remain', async () => {
    const [first, second] = await Promise.all([user(), user()])
    const concert = await event({ seats: 4 })
    const responses = await Promise.all([book(concert.id, tokenFor(first.id), { tickets: 2 }),
      book(concert.id, tokenFor(second.id), { tickets: 2 })])
    expect(responses.map(response => response.status)).toEqual([201, 201])
    const bookings = await database.booking.findMany({ where: { eventId: concert.id } })
    expect(bookings).toHaveLength(2)
    expect(bookings.reduce((sum, booking) => sum + booking.ticketQuantity, 0)).toBe(4)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(0)
  })

  it('rolls back the seat deduction if inserting the booking fails', async () => {
    const account = await user()
    const concert = await event({ seats: 2 })
    await database.$executeRawUnsafe(`CREATE FUNCTION b6_reject_booking_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test-only insert failure'; END $$`)
    try {
      await database.$executeRawUnsafe(`CREATE TRIGGER b6_reject_booking_insert BEFORE INSERT ON "Booking" FOR EACH ROW EXECUTE FUNCTION b6_reject_booking_insert()`)
      try {
        const response = await book(concert.id, tokenFor(account.id), { tickets: 1 })
        expect(response.status).toBe(500)
        expect(response.body.error.code).toBe('INTERNAL_ERROR')
        expect(JSON.stringify(response.body)).not.toContain('test-only insert failure')
        expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(2)
        expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
      } finally {
        await database.$executeRawUnsafe(`DROP TRIGGER b6_reject_booking_insert ON "Booking"`)
      }
    } finally {
      await database.$executeRawUnsafe(`DROP FUNCTION b6_reject_booking_insert()`)
    }
  })

  it('never confirms a stale price while an administrator changes it', async () => {
    const account = await user()
    const concert = await event({ seats: 2, price: 1000 })
    let pendingBooking: Promise<Awaited<ReturnType<typeof book>>> | undefined
    await database.$transaction(async transaction => {
      await transaction.event.update({ where: { id: concert.id }, data: { ticketPrice: 2000 } })
      pendingBooking = Promise.resolve(book(concert.id, tokenFor(account.id), { tickets: 1 }))
      await new Promise(resolve => setTimeout(resolve, 100))
    })
    const response = await pendingBooking!
    expect([201, 409]).toContain(response.status)
    if (response.status === 201) {
      expect(response.body.booking.totalPrice).toBe(20)
      expect((await database.booking.findUniqueOrThrow({ where: { id: response.body.booking.id } })).totalPrice).toBe(2000)
    } else {
      expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
    }
    const bookings = await database.booking.findMany({ where: { eventId: concert.id } })
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(2 - bookings.length)
  })

  it('rejects a booking when the event starts while its seat update waits on a row lock', async () => {
    const account = await user()
    const concert = await event({ seats: 1, dateTime: new Date(Date.now() + 400) })
    let pendingBooking: Promise<Awaited<ReturnType<typeof book>>> | undefined
    await competingDatabase.$transaction(async transaction => {
      await transaction.event.update({ where: { id: concert.id }, data: { name: 'Locked concert' } })
      pendingBooking = Promise.resolve(book(concert.id, tokenFor(account.id), { tickets: 1 }))
      await new Promise(resolve => setTimeout(resolve, 650))
    })
    const response = await pendingBooking!
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EVENT_STARTED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(1)
    expect(await database.booking.count({ where: { eventId: concert.id } })).toBe(0)
  })
})
