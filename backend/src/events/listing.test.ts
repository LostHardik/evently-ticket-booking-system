import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Listing tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B5-${randomUUID()}`.toUpperCase()
const eventCode = () => `${prefix}-${randomUUID()}`.toUpperCase()
const future = (days: number) => new Date(Date.now() + days * 86_400_000)

async function event(overrides: Partial<Parameters<typeof database.event.create>[0]['data']> = {}) {
  return database.event.create({ data: { eventCode: eventCode(), name: 'B5 concert', venue: 'Test hall',
    category: 'Music', dateTime: future(30), ticketPrice: 1234, availableSeats: 20, ...overrides } })
}

beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
})

afterAll(async () => {
  try {
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
  } finally {
    await database.$disconnect()
  }
})

describe('GET /api/events', () => {
  it('returns an empty array with 200 when no upcoming event exists', async () => {
    const response = await request(application).get('/api/events')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ events: [] })
  })

  it('lists upcoming events publicly in date and stable ID order, including sold-out events', async () => {
    const later = await event({ dateTime: future(80), name: 'Later' })
    const sameTime = future(60)
    const firstTie = await event({ dateTime: sameTime, name: 'First tie', availableSeats: 0 })
    const secondTie = await event({ dateTime: sameTime, name: 'Second tie' })
    await event({ dateTime: future(-2), name: 'Past' })
    await event({ dateTime: new Date(), name: 'Now' })
    const response = await request(application).get('/api/events')
    expect(response.status).toBe(200)
    const expectedTieIds = [firstTie.id, secondTie.id].sort()
    expect(response.body.events.map((item: { id: string }) => item.id)).toEqual([...expectedTieIds, later.id])
    expect(response.body.events[0]).toEqual({ id: expectedTieIds[0], eventCode: expect.any(String),
      name: expect.any(String), venue: 'Test hall', category: 'Music', dateTime: sameTime.toISOString(),
      ticketPrice: 12.34, availableSeats: expect.any(Number) })
    expect(response.body.events.some((item: { availableSeats: number }) => item.availableSeats === 0)).toBe(true)
  })
})
