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

describe('PostgreSQL integrity', () => {
  async function createUser() {
    const user = await database.user.create({ data: {
      name: 'Integrity user', email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash',
    } })
    userIds.push(user.id)
    return user
  }

  async function createEvent() {
    const event = await database.event.create({ data: eventData() })
    eventIds.push(event.id)
    return event
  }

  it('rejects a duplicate email', async () => {
    const user = await createUser()
    await expect(database.user.create({ data: {
      name: 'Duplicate user', email: user.email, passwordHash: 'test-only-hash',
    } })).rejects.toMatchObject({ code: 'P2002' })
  })

  it('rejects a duplicate event code and an update to an existing code', async () => {
    const first = await createEvent()
    const second = await createEvent()
    await expect(database.event.create({ data: { ...eventData(), eventCode: first.eventCode } }))
      .rejects.toMatchObject({ code: 'P2002' })
    await expect(database.event.update({ where: { id: second.id }, data: { eventCode: first.eventCode } }))
      .rejects.toMatchObject({ code: 'P2002' })
  })

  it('rejects bookings with missing users or events', async () => {
    const user = await createUser()
    const event = await createEvent()
    await expect(database.booking.create({ data: {
      userId: `missing-${randomUUID()}`, eventId: event.id, ticketQuantity: 1, totalPrice: 2500,
    } })).rejects.toMatchObject({ code: 'P2003' })
    await expect(database.booking.create({ data: {
      userId: user.id, eventId: `missing-${randomUUID()}`, ticketQuantity: 1, totalPrice: 2500,
    } })).rejects.toMatchObject({ code: 'P2003' })
  })

  it.each([
    ['negative ticket price', { ticketPrice: -1 }],
    ['negative available seats', { availableSeats: -1 }],
  ])('rejects an event with %s', async (_description, invalid) => {
    await expect(database.event.create({ data: { ...eventData(), ...invalid } })
      .then((event) => { eventIds.push(event.id); return event })).rejects.toThrow()
  })

  it.each([0, -1])('rejects a booking quantity of %i', async (ticketQuantity) => {
    const user = await createUser()
    const event = await createEvent()
    await expect(database.booking.create({ data: {
      userId: user.id, eventId: event.id, ticketQuantity, totalPrice: 0,
    } }).then((booking) => { bookingIds.push(booking.id); return booking })).rejects.toThrow()
  })

  it('rejects a negative booking total', async () => {
    const user = await createUser()
    const event = await createEvent()
    await expect(database.booking.create({ data: {
      userId: user.id, eventId: event.id, ticketQuantity: 1, totalPrice: -1,
    } }).then((booking) => { bookingIds.push(booking.id); return booking })).rejects.toThrow()
  })

  it('rejects invalid database enum values', async () => {
    await expect(database.$queryRawUnsafe('SELECT \'INVALID\'::"Role"')).rejects.toThrow()
    await expect(database.$queryRawUnsafe('SELECT \'INVALID\'::"BookingStatus"')).rejects.toThrow()
  })

  it('preserves booking history when a linked user or event is deleted', async () => {
    const user = await createUser()
    const event = await createEvent()
    const booking = await database.booking.create({ data: {
      userId: user.id, eventId: event.id, ticketQuantity: 1, totalPrice: 2500,
    } })
    bookingIds.push(booking.id)

    await expect(database.user.delete({ where: { id: user.id } })).rejects.toMatchObject({ code: 'P2003' })
    await expect(database.event.delete({ where: { id: event.id } })).rejects.toMatchObject({ code: 'P2003' })
    expect(await database.booking.findUnique({ where: { id: booking.id } })).not.toBeNull()
  })

  it('persists data after disconnecting and reconnecting', async () => {
    const user = await createUser()
    const secondClient = new PrismaClient({ datasources: { db: { url: testUrl } } })
    try {
      await secondClient.$connect()
      expect(await secondClient.user.findUnique({ where: { id: user.id } })).toMatchObject({ email: user.email })
    } finally {
      await secondClient.$disconnect()
    }
  })
})
