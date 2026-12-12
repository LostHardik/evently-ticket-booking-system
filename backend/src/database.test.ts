import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

if (existsSync('.env')) process.loadEnvFile('.env')

const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl) throw new Error('Set DATABASE_URL and TEST_DATABASE_URL before running database tests.')

const developmentDatabase = new URL(developmentUrl)
const testDatabase = new URL(testUrl)
const testName = decodeURIComponent(testDatabase.pathname.slice(1))
if (!['postgresql:', 'postgres:'].includes(testDatabase.protocol)
  || !testName.endsWith('_test')
  || (developmentDatabase.host === testDatabase.host && developmentDatabase.pathname === testDatabase.pathname)) {
  throw new Error('TEST_DATABASE_URL must point to a separate PostgreSQL database ending in _test.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const userIds: string[] = []
const eventIds: string[] = []
const bookingIds: string[] = []

function eventData() {
  return {
    eventCode: `B2-${randomUUID()}`,
    name: 'Test event',
    venue: 'Test venue',
    category: 'Test category',
    dateTime: new Date('2030-01-01T12:00:00.000Z'),
    ticketPrice: 2500,
    availableSeats: 12,
  }
}

beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRawUnsafe<{ name: string }[]>('SELECT current_database() AS name')
  expect(rows[0].name).toBe(testName)
})

afterAll(async () => {
  try {
    if (bookingIds.length) await database.booking.deleteMany({ where: { id: { in: bookingIds } } })
    if (eventIds.length) await database.event.deleteMany({ where: { id: { in: eventIds } } })
    if (userIds.length) await database.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await database.$disconnect()
  }
})

describe('PostgreSQL models and relationships', () => {
  it('creates and retrieves a user with a generated ID, default role, and timestamp', async () => {
    const user = await database.user.create({ data: {
      name: 'Test user', email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash',
    } })
    userIds.push(user.id)

    expect(user.id).toEqual(expect.any(String))
    expect(user.role).toBe('USER')
    expect(user.createdAt).toBeInstanceOf(Date)
    expect(await database.user.findUnique({ where: { id: user.id } })).toEqual(user)
  })

  it('creates and retrieves an event with its price stored as integer paise', async () => {
    const event = await database.event.create({ data: eventData() })
    eventIds.push(event.id)

    expect(event.id).toEqual(expect.any(String))
    expect(event.ticketPrice).toBe(2500)
    expect(await database.event.findUnique({ where: { id: event.id } })).toEqual(event)
  })

  it('creates a booking linked to its user and event with default status and timestamp', async () => {
    const user = await database.user.create({ data: {
      name: 'Booking user', email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash',
    } })
    userIds.push(user.id)
    const event = await database.event.create({ data: eventData() })
    eventIds.push(event.id)
    const booking = await database.booking.create({ data: {
      userId: user.id, eventId: event.id, ticketQuantity: 2, totalPrice: 5000,
    }, include: { user: true, event: true } })
    bookingIds.push(booking.id)

    expect(booking.id).toEqual(expect.any(String))
    expect(booking.status).toBe('CONFIRMED')
    expect(booking.bookedAt).toBeInstanceOf(Date)
    expect(booking.user.id).toBe(user.id)
    expect(booking.event.id).toBe(event.id)
    expect(await database.booking.findUnique({ where: { id: booking.id } })).toMatchObject({ userId: user.id, eventId: event.id })
  })
})
