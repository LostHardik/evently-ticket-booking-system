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
  throw new Error('Inventory audit requires a separate PostgreSQL _test database.')
}

const firstDatabase = new PrismaClient({ datasources: { db: { url: testUrl } } })
const secondDatabase = new PrismaClient({ datasources: { db: { url: testUrl } } })
const firstApp = createApp(undefined, firstDatabase)
const secondApp = createApp(undefined, secondDatabase)
const prefix = `B8-AUDIT-${randomUUID()}`.toUpperCase()
const userIds: string[] = []
const eventIds: string[] = []

async function user(role: 'ADMIN' | 'USER') {
  const account = await firstDatabase.user.create({ data: { name: 'Inventory tester',
    email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash', role } })
  userIds.push(account.id)
  return `Bearer ${jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: account.id, expiresIn: '1h' })}`
}

async function event(seats: number) {
  const created = await firstDatabase.event.create({ data: { eventCode: `${prefix}-${randomUUID()}`.toUpperCase(),
    name: 'Before edit', venue: 'Test hall', category: 'Music', dateTime: new Date('2100-01-01T12:00:00.000Z'),
    ticketPrice: 1000, availableSeats: seats } })
  eventIds.push(created.id)
  return created
}

async function booking(userId: string, eventId: string, tickets: number) {
  return firstDatabase.booking.create({ data: { userId, eventId, ticketQuantity: tickets, totalPrice: tickets * 1000 } })
}

let admin: string
let customer: string
let customerId: string
beforeAll(async () => {
  await Promise.all([firstDatabase.$connect(), secondDatabase.$connect()])
  const rows = await firstDatabase.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
  admin = await user('ADMIN')
  const account = await firstDatabase.user.create({ data: { name: 'Inventory customer',
    email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash' } })
  userIds.push(account.id)
  customerId = account.id
  customer = `Bearer ${jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: account.id, expiresIn: '1h' })}`
})

afterAll(async () => {
  try {
    await firstDatabase.booking.deleteMany({ where: { eventId: { in: eventIds } } })
    await firstDatabase.event.deleteMany({ where: { id: { in: eventIds } } })
    await firstDatabase.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await Promise.all([firstDatabase.$disconnect(), secondDatabase.$disconnect()])
  }
})

const add = (app: typeof firstApp, id: string, seats: number) => request(app)
  .post(`/api/events/${id}/add-seats`).set('Authorization', admin).send({ seats })
const book = (app: typeof firstApp, id: string, tickets: number) => request(app)
  .post(`/api/events/${id}/book`).set('Authorization', customer).send({ tickets })
const cancel = (app: typeof firstApp, id: string) => request(app)
  .post(`/api/bookings/${id}/cancel`).set('Authorization', customer).send({})
const seatsFor = async (id: string) => (await firstDatabase.event.findUniqueOrThrow({ where: { id } })).availableSeats

describe('inventory concurrency audit', () => {
  it('keeps both simultaneous seat additions: 100 + 20 + 30 = 150', async () => {
    const concert = await event(100)
    const results = await Promise.all([add(firstApp, concert.id, 20), add(secondApp, concert.id, 30)])
    expect(results.map(result => result.status)).toEqual([200, 200])
    expect(await seatsFor(concert.id)).toBe(150)
  })

  it('combines a booking and seat addition: 100 - 10 + 20 = 110', async () => {
    const concert = await event(100)
    const results = await Promise.all([book(firstApp, concert.id, 10), add(secondApp, concert.id, 20)])
    expect(results.map(result => result.status)).toEqual([201, 200])
    expect(await seatsFor(concert.id)).toBe(110)
    expect(await firstDatabase.booking.count({ where: { eventId: concert.id, status: 'CONFIRMED' } })).toBe(1)
  })

  it('combines cancellation and addition: 90 + 10 + 20 = 120', async () => {
    const concert = await event(90)
    const original = await booking(customerId, concert.id, 10)
    const results = await Promise.all([cancel(firstApp, original.id), add(secondApp, concert.id, 20)])
    expect(results.map(result => result.status)).toEqual([200, 200])
    expect(await seatsFor(concert.id)).toBe(120)
    expect((await firstDatabase.booking.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('CANCELLED')
  })

  it('combines booking, cancellation and addition without losing any inventory', async () => {
    const concert = await event(50)
    const original = await booking(customerId, concert.id, 5)
    const results = await Promise.all([book(firstApp, concert.id, 7), cancel(secondApp, original.id),
      add(firstApp, concert.id, 13)])
    expect(results.map(result => result.status)).toEqual([201, 200, 200])
    expect(await seatsFor(concert.id)).toBe(61)
    expect(await firstDatabase.booking.count({ where: { eventId: concert.id, status: 'CONFIRMED' } })).toBe(1)
  })

  it('restores the same booking only once under repeated simultaneous cancellation', async () => {
    const concert = await event(7)
    const original = await booking(customerId, concert.id, 3)
    const results = await Promise.all([cancel(firstApp, original.id), cancel(secondApp, original.id)])
    expect(results.map(result => result.status).sort()).toEqual([200, 409])
    expect(await seatsFor(concert.id)).toBe(10)
  })

  it('never oversells the final seat to two concurrent customers', async () => {
    const concert = await event(1)
    const otherCustomer = await user('USER')
    const otherBooking = request(secondApp).post(`/api/events/${concert.id}/book`)
      .set('Authorization', otherCustomer).send({ tickets: 1 })
    const results = await Promise.all([book(firstApp, concert.id, 1), otherBooking])
    expect(results.map(result => result.status).sort()).toEqual([201, 409])
    expect(await seatsFor(concert.id)).toBe(0)
    expect(await firstDatabase.booking.count({ where: { eventId: concert.id, status: 'CONFIRMED' } })).toBe(1)
  })

  it('ordinary event edits preserve inventory changed by a concurrent addition', async () => {
    const concert = await event(10)
    const edit = request(firstApp).put(`/api/events/${concert.id}`).set('Authorization', admin).send({
      eventCode: concert.eventCode, name: 'After edit', venue: concert.venue, category: concert.category,
      dateTime: concert.dateTime.toISOString(), ticketPrice: 10,
    })
    const results = await Promise.all([edit, add(secondApp, concert.id, 5)])
    expect(results.map(result => result.status)).toEqual([200, 200])
    expect((await firstDatabase.event.findUniqueOrThrow({ where: { id: concert.id } })).name).toBe('After edit')
    expect(await seatsFor(concert.id)).toBe(15)
  })

  it('prevents two concurrent additions from exceeding the integer limit', async () => {
    const concert = await event(2_147_483_637)
    const results = await Promise.all([add(firstApp, concert.id, 7), add(secondApp, concert.id, 7)])
    expect(results.map(result => result.status).sort()).toEqual([200, 409])
    expect(await seatsFor(concert.id)).toBe(2_147_483_644)
  })
})
