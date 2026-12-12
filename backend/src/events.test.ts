import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app.js'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.JWT_SECRET = randomBytes(48).toString('base64url')
process.env.JWT_EXPIRES_IN = '1h'
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Event API tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B4-${randomUUID()}`
const userIds: string[] = []
const eventCode = () => `${prefix}-${randomUUID()}`
const input = () => ({ eventCode: eventCode(), name: '  Test concert  ', venue: '  Test hall  ',
  category: '  Music  ', dateTime: '2030-06-01T18:30:00.000Z', ticketPrice: 12.34, availableSeats: 20 })

async function account(role: 'ADMIN' | 'USER') {
  const user = await database.user.create({ data: { name: 'API tester', email: `${randomUUID()}@example.test`,
    passwordHash: 'test-only-hash', role } })
  userIds.push(user.id)
  return `Bearer ${jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: user.id, expiresIn: '1h' })}`
}

let admin: string
let customer: string
beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
  admin = await account('ADMIN')
  customer = await account('USER')
})

afterAll(async () => {
  try {
    await database.booking.deleteMany({ where: { event: { eventCode: { startsWith: prefix } } } })
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
    await database.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await database.$disconnect()
  }
})

describe('POST /api/events', () => {
  it('creates a trimmed event with a server ID, UTC date and integer paise in PostgreSQL', async () => {
    const body = input()
    body.eventCode = body.eventCode.toLowerCase()
    const response = await request(application).post('/api/events').set('Authorization', admin).send(body)
    expect(response.status).toBe(201)
    expect(response.body.event).toMatchObject({ id: expect.any(String), eventCode: body.eventCode.toUpperCase(),
      name: 'Test concert', venue: 'Test hall', category: 'Music', dateTime: body.dateTime,
      ticketPrice: 12.34, availableSeats: 20 })
    const stored = await database.event.findUniqueOrThrow({ where: { id: response.body.event.id } })
    expect(stored.ticketPrice).toBe(1234)
    expect(stored.dateTime.toISOString()).toBe(body.dateTime)
  })

  it.each([
    [{}, 'missing fields'],
    [{ name: '   ' }, 'blank name'],
    [{ venue: 3 }, 'non-string venue'],
    [{ dateTime: 'not-a-date' }, 'invalid date'],
    [{ dateTime: '2030-02-30T18:30:00.000Z' }, 'invalid calendar date'],
    [{ ticketPrice: -1 }, 'negative price'],
    [{ ticketPrice: 0.001 }, 'sub-paise price'],
    [{ ticketPrice: 21474836.48 }, 'price overflow'],
    [{ availableSeats: -1 }, 'negative seats'],
    [{ availableSeats: 1.5 }, 'fractional seats'],
    [{ availableSeats: 2147483648 }, 'seat overflow'],
    [{ id: 'client-id' }, 'client-supplied ID'],
  ])('rejects %s (%s) without inserting an event', async (change, _reason) => {
    const body = Object.keys(change).length ? { ...input(), ...change } : { eventCode: eventCode() }
    const response = await request(application).post('/api/events').set('Authorization', admin).send(body)
    expect(response.status).toBe(400)
    expect(await database.event.count({ where: { eventCode: body.eventCode.toUpperCase() } })).toBe(0)
  })

  it('rejects duplicate codes after normalization', async () => {
    const body = input()
    expect((await request(application).post('/api/events').set('Authorization', admin).send(body)).status).toBe(201)
    const response = await request(application).post('/api/events').set('Authorization', admin)
      .send({ ...input(), eventCode: `  ${body.eventCode.toLowerCase()}  ` })
    expect(response.status).toBe(409)
    expect(await database.event.count({ where: { eventCode: body.eventCode.toUpperCase() } })).toBe(1)
  })

  it('requires authentication and an ADMIN account', async () => {
    const body = input()
    expect((await request(application).post('/api/events').send(body)).status).toBe(401)
    expect((await request(application).post('/api/events').set('Authorization', customer).send(body)).status).toBe(403)
    expect(await database.event.count({ where: { eventCode: body.eventCode } })).toBe(0)
  })
})
