import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
