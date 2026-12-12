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
const application = createApp(undefined, database)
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
