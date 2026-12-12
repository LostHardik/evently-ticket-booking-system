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
  throw new Error('Add-seats tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const competingDatabase = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B8-${randomUUID()}`.toUpperCase()
const userIds: string[] = []
const eventIds: string[] = []
const tokenFor = (id: string) => `Bearer ${jwt.sign({}, process.env.JWT_SECRET!,
  { algorithm: 'HS256', subject: id, expiresIn: '1h' })}`

async function user(role: 'ADMIN' | 'USER') {
  const account = await database.user.create({ data: { name: 'B8 account', email: `${randomUUID()}@example.test`,
    passwordHash: 'test-only-hash', role } })
  userIds.push(account.id)
  return account
}

async function event(options: { seats?: number, dateTime?: Date } = {}) {
  const created = await database.event.create({ data: { eventCode: `${prefix}-${randomUUID()}`.toUpperCase(),
    name: 'Test concert', venue: 'Test hall', category: 'Music',
    dateTime: options.dateTime ?? new Date('2100-01-01T12:00:00.000Z'),
    ticketPrice: 1234, availableSeats: options.seats ?? 5 } })
  eventIds.push(created.id)
  return created
}

const addSeats = (eventId: string, token: string, body: Record<string, unknown>) => request(application)
  .post(`/api/events/${eventId}/add-seats`).set('Authorization', token).send(body)

let adminToken: string
let customerToken: string
let customerId: string
beforeAll(async () => {
  await database.$connect()
  await competingDatabase.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
  adminToken = tokenFor((await user('ADMIN')).id)
  const customer = await user('USER')
  customerId = customer.id
  customerToken = tokenFor(customer.id)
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

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats to a sold-out upcoming event and returns the persisted event without changing bookings', async () => {
    const concert = await event({ seats: 0 })
    const original = await database.booking.create({ data: { userId: customerId, eventId: concert.id,
      ticketQuantity: 2, totalPrice: 2468 } })
    const response = await addSeats(concert.id, adminToken, { seats: 5 })
    expect(response.status).toBe(200)
    expect(response.body.event).toEqual({ id: concert.id, eventCode: concert.eventCode,
      name: concert.name, venue: concert.venue, category: concert.category,
      dateTime: concert.dateTime.toISOString(), ticketPrice: 12.34, availableSeats: 5 })
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
    expect(await database.booking.findUnique({ where: { id: original.id } })).toEqual(original)
  })

  it.each([
    [{}, 'missing'], [{ seats: 0 }, 'zero'], [{ seats: -1 }, 'negative'],
    [{ seats: 1.5 }, 'fractional'], [{ seats: '2' }, 'string'], [{ seats: true }, 'boolean'],
    [{ seats: 2_147_483_648 }, 'quantity overflow'],
    [{ seats: 1, availableSeats: 100 }, 'client-supplied replacement inventory'],
  ])('rejects %s (%s) without changing inventory', async (body, _reason) => {
    const concert = await event({ seats: 5 })
    const response = await addSeats(concert.id, adminToken, body)
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('INVALID_SEATS')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
  })

  it('returns 409 when the addition would overflow stored inventory', async () => {
    const concert = await event({ seats: 2_147_483_646 })
    const response = await addSeats(concert.id, adminToken, { seats: 2 })
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('INVENTORY_LIMIT')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(2_147_483_646)
  })

  it('returns 404 for a missing event', async () => {
    const response = await addSeats('missing-event', adminToken, { seats: 2 })
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND')
  })

  it('requires authentication and ADMIN role', async () => {
    const concert = await event({ seats: 5 })
    expect((await request(application).post(`/api/events/${concert.id}/add-seats`).send({ seats: 2 })).status).toBe(401)
    expect((await addSeats(concert.id, customerToken, { seats: 2 })).status).toBe(403)
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
  })

  it('rejects a past event without changing seats', async () => {
    const concert = await event({ dateTime: new Date('2020-01-01T12:00:00.000Z') })
    const response = await addSeats(concert.id, adminToken, { seats: 2 })
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EVENT_STARTED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
  })

  it('rejects an event starting at the exact current instant', async () => {
    const now = new Date()
    const concert = await event({ dateTime: now })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    try {
      const response = await addSeats(concert.id, adminToken, { seats: 2 })
      expect(response.status).toBe(409)
      expect(response.body.error.code).toBe('EVENT_STARTED')
      expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
    } finally {
      vi.useRealTimers()
    }
  })

  it('rolls back an addition if the event starts while its row is locked', async () => {
    const concert = await event({ seats: 5, dateTime: new Date(Date.now() + 400) })
    let pending: Promise<Awaited<ReturnType<typeof addSeats>>> | undefined
    await competingDatabase.$transaction(async transaction => {
      await transaction.event.update({ where: { id: concert.id }, data: { name: 'Locked concert' } })
      pending = Promise.resolve(addSeats(concert.id, adminToken, { seats: 2 }))
      await new Promise(resolve => setTimeout(resolve, 650))
    })
    const response = await pending!
    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EVENT_STARTED')
    expect((await database.event.findUniqueOrThrow({ where: { id: concert.id } })).availableSeats).toBe(5)
  })
})
