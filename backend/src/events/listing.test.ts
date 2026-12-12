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
  throw new Error('Listing tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B5-${randomUUID()}`.toUpperCase()
const eventCode = () => `${prefix}-${randomUUID()}`.toUpperCase()
const future = (days: number) => new Date(Date.now() + days * 86_400_000)
let token: string
const get = (path: string) => request(application).get(path).set('Authorization', token)

async function event(overrides: Partial<Parameters<typeof database.event.create>[0]['data']> = {}) {
  return database.event.create({ data: { eventCode: eventCode(), name: 'B5 concert', venue: 'Test hall',
    category: 'Music', dateTime: future(30), ticketPrice: 1234, availableSeats: 20, ...overrides } })
}

beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
  const user = await database.user.create({ data: { name: 'B6 listing user', email: `${randomUUID()}@example.test`, passwordHash: 'test-only-hash' } })
  token = `Bearer ${jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: user.id, expiresIn: '1h' })}`
  userId = user.id
})

let userId: string

afterAll(async () => {
  try {
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
    if (userId) await database.user.delete({ where: { id: userId } })
  } finally {
    await database.$disconnect()
  }
})

describe('GET /api/events', () => {
  it('loads one event by ID for a direct details route', async () => {
    const stored = await event({ name: 'Direct details' })
    try {
      const response = await get(`/api/events/${stored.id}`)
      expect(response.status).toBe(200)
      expect(response.body.event).toMatchObject({ id: stored.id, name: 'Direct details', ticketPrice: 12.34 })
      expect((await get('/api/events/missing')).status).toBe(404)
    } finally { await database.event.delete({ where: { id: stored.id } }) }
  })
  it('requires a valid JWT for listing and search', async () => {
    expect((await request(application).get('/api/events')).status).toBe(401)
    expect((await request(application).get('/api/events/search')).status).toBe(401)
    expect((await request(application).get('/api/events').set('Authorization', 'Bearer invalid')).status).toBe(401)
  })
  it('returns an empty array with 200 when no upcoming event exists', async () => {
    const response = await get('/api/events')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ events: [] })
  })

  it('lists upcoming events for a signed-in user in date and stable ID order, including sold-out events', async () => {
    const later = await event({ dateTime: future(80), name: 'Later' })
    const sameTime = future(60)
    const firstTie = await event({ dateTime: sameTime, name: 'First tie', availableSeats: 0 })
    const secondTie = await event({ dateTime: sameTime, name: 'Second tie' })
    await event({ dateTime: future(-2), name: 'Past' })
    await event({ dateTime: new Date(), name: 'Now' })
    const response = await get('/api/events')
    expect(response.status).toBe(200)
    const expectedTieIds = [firstTie.id, secondTie.id].sort()
    expect(response.body.events.map((item: { id: string }) => item.id)).toEqual([...expectedTieIds, later.id])
    expect(response.body.events[0]).toEqual({ id: expectedTieIds[0], eventCode: expect.any(String),
      name: expect.any(String), venue: 'Test hall', category: 'Music', dateTime: sameTime.toISOString(),
      ticketPrice: 12.34, availableSeats: expect.any(Number) })
    expect(response.body.events.some((item: { availableSeats: number }) => item.availableSeats === 0)).toBe(true)
  })

  it('excludes an event starting at the exact current instant', async () => {
    const now = new Date()
    const startingNow = await event({ dateTime: now, name: 'Starting now' })
    const startingLater = await event({ dateTime: new Date(now.getTime() + 1), name: 'Starting later' })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    try {
      const response = await get('/api/events')
      expect(response.status).toBe(200)
      const resultIds = response.body.events.map((item: { id: string }) => item.id)
      expect(resultIds).not.toContain(startingNow.id)
      expect(resultIds).toContain(startingLater.id)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('GET /api/events/search', () => {
  let jazzNight: Awaited<ReturnType<typeof event>>
  let jazzFestival: Awaited<ReturnType<typeof event>>
  let summit: Awaited<ReturnType<typeof event>>
  let sports: Awaited<ReturnType<typeof event>>
  const ids = (response: { body: { events: { id: string }[] } }) => response.body.events.map(item => item.id)

  beforeAll(async () => {
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
    jazzNight = await event({ name: 'Jazz Night', venue: 'City Hall', category: 'Music',
      dateTime: new Date('2100-01-10T00:00:00.000Z'), ticketPrice: 0, availableSeats: 0 })
    jazzFestival = await event({ name: 'Jazz Festival', venue: 'City Arena', category: 'Music',
      dateTime: new Date('2100-01-10T23:59:59.000Z'), ticketPrice: 1234 })
    summit = await event({ name: 'Tech Summit', venue: 'Conference Center', category: 'Conference',
      dateTime: new Date('2100-01-11T12:00:00.000Z'), ticketPrice: 5000 })
    sports = await event({ name: 'Sports Day', venue: 'City Hall', category: 'Sports',
      dateTime: new Date('2100-02-01T12:00:00.000Z'), ticketPrice: 1235 })
    await event({ name: 'Jazz Past', dateTime: new Date('2020-01-01T12:00:00.000Z') })
  })

  it('matches names and venues by case-insensitive substring and category by exact value', async () => {
    const name = await get('/api/events/search').query({ name: ' jAzZ ' })
    expect(name.status).toBe(200)
    expect(ids(name)).toEqual([jazzNight.id, jazzFestival.id])
    expect(ids(await get('/api/events/search').query({ venue: ' cItY ' })))
      .toEqual([jazzNight.id, jazzFestival.id, sports.id])
    expect(ids(await get('/api/events/search').query({ category: 'Music' })))
      .toEqual([jazzNight.id, jazzFestival.id])
    expect(ids(await get('/api/events/search').query({ category: 'music' }))).toEqual([])
  })

  it('accepts the current frontend search and date names', async () => {
    const response = await get('/api/events/search')
      .query({ search: 'jazz', startDate: '2100-01-10', endDate: '2100-01-10' })
    expect(response.status).toBe(200)
    expect(ids(response)).toEqual([jazzNight.id, jazzFestival.id])
  })

  it('includes complete UTC start and end dates and supports open date ranges', async () => {
    expect(ids(await get('/api/events/search').query({ fromDate: '2100-01-10', toDate: '2100-01-10' })))
      .toEqual([jazzNight.id, jazzFestival.id])
    expect(ids(await get('/api/events/search').query({ fromDate: '2100-01-11' })))
      .toEqual([summit.id, sports.id])
    expect(ids(await get('/api/events/search').query({ toDate: '2100-01-10' })))
      .toEqual([jazzNight.id, jazzFestival.id])
  })

  it('includes exact price boundaries, accepts zero and compares integer paise', async () => {
    expect(ids(await get('/api/events/search').query({ minPrice: '12.34', maxPrice: '12.34' })))
      .toEqual([jazzFestival.id])
    expect(ids(await get('/api/events/search').query({ maxPrice: '0' })))
      .toEqual([jazzNight.id])
    expect(ids(await get('/api/events/search').query({ minPrice: '12.35' })))
      .toEqual([summit.id, sports.id])
  })

  it('combines filters using AND and returns an empty array when none match', async () => {
    const match = await get('/api/events/search').query({ name: 'jazz', venue: 'arena',
      category: 'Music', fromDate: '2100-01-10', toDate: '2100-01-10', minPrice: '12.34', maxPrice: '12.34' })
    expect(ids(match)).toEqual([jazzFestival.id])
    const none = await get('/api/events/search').query({ name: 'jazz', category: 'Sports' })
    expect(none.status).toBe(200)
    expect(none.body).toEqual({ events: [] })
  })

  it('matches the upcoming listing with no filters or blank optional text', async () => {
    const listing = await get('/api/events')
    const search = await get('/api/events/search')
    expect(search.status).toBe(200)
    expect(search.body).toEqual(listing.body)
    expect((await get('/api/events/search').query({ name: '  ', venue: '', category: ' ' })).body)
      .toEqual(listing.body)
    expect((await get('/api/events/search').query({ fromDate: '', toDate: ' ', minPrice: '', maxPrice: ' ' })).body)
      .toEqual(listing.body)
  })

  it.each([
    [{ fromDate: '2100-02-30' }, 'invalid calendar date'],
    [{ toDate: '2100-1-10' }, 'non-ISO date'],
    [{ fromDate: '2100-02-01', toDate: '2100-01-10' }, 'reversed dates'],
    [{ minPrice: '-1' }, 'negative price'],
    [{ minPrice: 'NaN' }, 'invalid price'],
    [{ maxPrice: 'Infinity' }, 'non-finite price'],
    [{ maxPrice: '1.001' }, 'sub-paise price'],
    [{ maxPrice: '21474836.48' }, 'overflow price'],
    [{ minPrice: '12.35', maxPrice: '12.34' }, 'reversed prices'],
    [{ name: ['jazz', 'tech'] }, 'repeated name'],
    [{ minPrice: ['0', '1'] }, 'repeated price'],
    [{ name: 'Jazz', search: 'Tech' }, 'conflicting aliases'],
    [{ fromDate: { value: '2100-01-10' } }, 'non-string date'],
  ])('rejects invalid query %s (%s)', async (query, _reason) => {
    const response = await get('/api/events/search').query(query)
    expect(response.status).toBe(400)
    expect(response.body.error).toMatchObject({ code: 'INVALID_FILTER', message: expect.any(String) })
  })
})
