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
  throw new Error('Booking history tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B7-${randomUUID()}`.toUpperCase()
const userIds: string[] = []
const eventIds: string[] = []
const tokenFor = (id: string) => `Bearer ${jwt.sign({}, process.env.JWT_SECRET!,
  { algorithm: 'HS256', subject: id, expiresIn: '1h' })}`

async function user(role: 'USER' | 'ADMIN' = 'USER') {
  const account = await database.user.create({ data: { name: 'B7 account', email: `${randomUUID()}@example.test`,
    passwordHash: 'test-only-hash', role } })
  userIds.push(account.id)
  return account
}

async function event(options: { dateTime?: Date, seats?: number, price?: number } = {}) {
  const created = await database.event.create({ data: { eventCode: `${prefix}-${randomUUID()}`.toUpperCase(),
    name: 'Test concert', venue: 'Test hall', category: 'Music',
    dateTime: options.dateTime ?? new Date('2100-01-01T12:00:00.000Z'),
    ticketPrice: options.price ?? 2000, availableSeats: options.seats ?? 7 } })
  eventIds.push(created.id)
  return created
}

async function booking(userId: string, eventId: string, options: { tickets?: number, total?: number,
  status?: 'CONFIRMED' | 'CANCELLED', bookedAt?: Date } = {}) {
  return database.booking.create({ data: { userId, eventId, ticketQuantity: options.tickets ?? 2,
    totalPrice: options.total ?? 3000, status: options.status ?? 'CONFIRMED',
    ...(options.bookedAt ? { bookedAt: options.bookedAt } : {}) } })
}

const myBookings = (token: string) => request(application).get('/api/bookings/me').set('Authorization', token)
const cancel = (id: string, token: string, body: Record<string, unknown> = {}) => request(application)
  .post(`/api/bookings/${id}/cancel`).set('Authorization', token).send(body)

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

describe('GET /api/bookings/me', () => {
  it('returns only the authenticated user’s confirmed and cancelled bookings, newest first', async () => {
    const owner = await user()
    const other = await user()
    const pastEvent = await event({ dateTime: new Date('2020-01-01T12:00:00.000Z') })
    const upcomingEvent = await event({ price: 9999 })
    const earlier = await booking(owner.id, pastEvent.id, { bookedAt: new Date('2025-01-01T00:00:00.000Z') })
    const sameTime = new Date('2025-02-01T00:00:00.000Z')
    const firstTie = await booking(owner.id, upcomingEvent.id, { status: 'CANCELLED', bookedAt: sameTime })
    const secondTie = await booking(owner.id, upcomingEvent.id, { bookedAt: sameTime })
    await booking(other.id, upcomingEvent.id)
    const response = await myBookings(tokenFor(owner.id)).query({ userId: other.id })
    expect(response.status).toBe(200)
    expect(response.body.bookings.map((item: { id: string }) => item.id))
      .toEqual([...([firstTie.id, secondTie.id].sort().reverse()), earlier.id])
    expect(response.body.bookings).toHaveLength(3)
    expect(response.body.bookings[2]).toEqual({ id: earlier.id, eventId: pastEvent.id,
      eventName: 'Test concert', eventVenue: 'Test hall', eventCategory: 'Music',
      eventDateTime: pastEvent.dateTime.toISOString(), tickets: 2, unitPrice: 15,
      totalPrice: 30, createdAt: earlier.bookedAt.toISOString(), status: 'confirmed' })
    expect(response.body.bookings.some((item: { status: string }) => item.status === 'cancelled')).toBe(true)
    expect(JSON.stringify(response.body)).not.toContain(other.id)
    expect(JSON.stringify(response.body)).not.toContain('passwordHash')
    expect(response.body.bookings[0].unitPrice).toBe(15)
  })

  it('returns an empty array for a user with no bookings and 401 without a token', async () => {
    const account = await user()
    expect((await myBookings(tokenFor(account.id))).body).toEqual({ bookings: [] })
    expect((await request(application).get('/api/bookings/me')).status).toBe(401)
  })
})

describe('POST /api/bookings/:id/cancel', () => {
  it('lets the owner cancel once, restores the stored ticket count, and retains the price and timestamp', async () => {
    const owner = await user()
    const concert = await event({ seats: 7, price: 9999 })
    const original = await booking(owner.id, concert.id, { tickets: 3, total: 3003 })
    const response = await cancel(original.id, tokenFor(owner.id), { tickets: 99, eventId: 'wrong',
      userId: 'wrong', status: 'CONFIRMED' })
    expect(response.status).toBe(200)
    expect(response.body.booking).toEqual({ id: original.id, eventId: concert.id, eventName: 'Test concert',
      eventVenue: 'Test hall', eventCategory: 'Music', eventDateTime: concert.dateTime.toISOString(),
      tickets: 3, unitPrice: 10.01, totalPrice: 30.03,
      createdAt: original.bookedAt.toISOString(), status: 'cancelled' })
    expect(await database.booking.findUnique({ where: { id: original.id } })).toMatchObject({
      userId: owner.id, status: 'CANCELLED', ticketQuantity: 3, totalPrice: 3003,
      bookedAt: original.bookedAt })
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(10)
    expect((await myBookings(tokenFor(owner.id))).body.bookings).toContainEqual(response.body.booking)
  })

  it.each(['USER', 'ADMIN'] as const)('rejects another %s account without changing the booking or seats', async role => {
    const owner = await user()
    const other = await user(role)
    const concert = await event()
    const original = await booking(owner.id, concert.id)
    const response = await cancel(original.id, tokenFor(other.id))
    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('NOT_PERMITTED')
    expect((await database.booking.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('CONFIRMED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(7)
  })

  it('rejects a missing booking and unauthenticated requests', async () => {
    const owner = await user()
    expect((await cancel('missing-booking', tokenFor(owner.id))).status).toBe(404)
    expect((await request(application).post('/api/bookings/missing-booking/cancel').send({})).status).toBe(401)
  })

  it('rejects a second cancellation without restoring seats twice', async () => {
    const owner = await user()
    const concert = await event({ seats: 7 })
    const original = await booking(owner.id, concert.id, { status: 'CANCELLED', tickets: 3 })
    const response = await cancel(original.id, tokenFor(owner.id))
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('ALREADY_CANCELLED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(7)
    expect((await database.booking.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('CANCELLED')
  })

  it('rejects cancellation after the event has started', async () => {
    const owner = await user()
    const concert = await event({ dateTime: new Date('2020-01-01T12:00:00.000Z') })
    const original = await booking(owner.id, concert.id)
    const response = await cancel(original.id, tokenFor(owner.id))
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EVENT_STARTED')
    expect((await database.booking.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('CONFIRMED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(7)
  })

  it('rejects cancellation at the exact event start time', async () => {
    const owner = await user()
    const now = new Date()
    const concert = await event({ dateTime: now })
    const original = await booking(owner.id, concert.id)
    const token = tokenFor(owner.id)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    try {
      const response = await cancel(original.id, token)
      expect(response.status).toBe(409)
      expect(response.body.error.code).toBe('EVENT_STARTED')
      expect((await database.booking.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('CONFIRMED')
      expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(7)
    } finally {
      vi.useRealTimers()
    }
  })
})
