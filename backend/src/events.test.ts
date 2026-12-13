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
const prefix = `B4-${randomUUID()}`.toUpperCase()
const userIds: string[] = []
const eventCode = () => `${prefix}-${randomUUID()}`.toUpperCase()
const input = () => ({ eventCode: eventCode(), name: '  Test concert  ', venue: '  Test hall  ',
  category: '  Music  ', dateTime: '2030-06-01T18:30:00.000Z', ticketPrice: 12.34, availableSeats: 20 })
const updateInput = () => {
  const event = input()
  return { eventCode: event.eventCode, name: event.name, venue: event.venue,
    category: event.category, dateTime: event.dateTime, ticketPrice: event.ticketPrice }
}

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
    await database.booking.deleteMany({ where: { userId: { in: userIds } } })
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
    await database.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await database.$disconnect()
  }
})

describe('GET /api/admin/events', () => {
  it('returns past and upcoming events only to an administrator', async () => {
    const past = await database.event.create({ data: { eventCode: eventCode(), name: 'Past show', venue: 'Hall', category: 'Music', dateTime: new Date('2020-01-01T00:00:00.000Z'), ticketPrice: 100, availableSeats: 1 } })
    const upcoming = await database.event.create({ data: { eventCode: eventCode(), name: 'Future show', venue: 'Hall', category: 'Music', dateTime: new Date('2099-01-01T00:00:00.000Z'), ticketPrice: 100, availableSeats: 1 } })
    expect((await request(application).get('/api/admin/events')).status).toBe(401)
    expect((await request(application).get('/api/admin/events').set('Authorization', customer)).status).toBe(403)
    const response = await request(application).get('/api/admin/events').set('Authorization', admin)
    expect(response.status).toBe(200)
    expect(response.body.events.map((item: { id: string }) => item.id)).toEqual(expect.arrayContaining([past.id, upcoming.id]))
  })
})

describe('event cover images', () => {
  const coverImage = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'

  it('persists an admin upload, keeps it on ordinary edits and allows explicit removal', async () => {
    const body = { ...input(), coverImage }
    await request(application).post('/api/events').set('Authorization', customer).send(body).expect(403)
    const created = await request(application).post('/api/events').set('Authorization', admin).send(body).expect(201)
    const { id } = created.body.event
    const path = `/api/events/${id}`
    const changes = updateInput()
    await request(application).put(path).set('Authorization', admin).send(changes).expect(200)
    const detail = await request(application).get(path).set('Authorization', customer).expect(200)
    expect(detail.body.event.coverImage).toBe(coverImage)
    const list = await request(application).get('/api/events').set('Authorization', customer).expect(200)
    expect(list.body.events).toContainEqual(expect.objectContaining({ id, coverImage }))
    await request(application).put(path).set('Authorization', admin).send({ ...changes, coverImage: null }).expect(200)
    const removed = await request(application).get(path).set('Authorization', customer).expect(200)
    expect(removed.body.event.coverImage).toBeUndefined()
    const restored = await request(application).put(path).set('Authorization', admin).send({ ...changes, coverImage }).expect(200)
    expect(restored.body.event.coverImage).toBe(coverImage)
  })

  it('accepts a 16 by 9 WebP exported by Edge with an embedded colour profile', async () => {
    const coverImage = 'data:image/webp;base64,UklGRiICAABXRUJQVlA4WAoAAAAgAAAADwAACAAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggNAAAAPABAJ0BKhAACQABABwloAJ0ugH4AARMAAD+9bh//ppHjSPGkfFw/+6BP3QJ+6BP/c2gAAA='
    const created = await request(application).post('/api/events').set('Authorization', admin)
      .send({ ...input(), coverImage }).expect(201)
    expect(created.body.event.coverImage).toBe(coverImage)
  })

  it('rejects remote URLs, disguised files and oversized covers', async () => {
    for (const invalid of ['https://example.org/pic', 'data:image/webp;base64,SGVsbG8=', coverImage + 'A'.repeat(88000)]) {
      await request(application).post('/api/events').set('Authorization', admin)
        .send({ ...input(), coverImage: invalid }).expect(400)
    }
  })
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
    [{ ticketPrice: 1.000000001 }, 'tiny sub-paise price'],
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

describe('PUT /api/events/:id', () => {
  async function storedEvent() {
    return database.event.create({ data: { eventCode: eventCode(), name: 'Before', venue: 'Old hall',
      category: 'Music', dateTime: new Date('2030-06-01T18:30:00.000Z'), ticketPrice: 1234, availableSeats: 20 } })
  }

  it('updates details in PostgreSQL, retains its code and inventory, and preserves booking snapshots', async () => {
    const event = await storedEvent()
    const booking = await database.booking.create({ data: { eventId: event.id, userId: userIds[1],
      ticketQuantity: 2, totalPrice: 2468 } })
    const body = updateInput()
    const response = await request(application).put(`/api/events/${event.id}`).set('Authorization', admin)
      .send({ ...body, eventCode: event.eventCode, ticketPrice: 25.50 })
    expect(response.status).toBe(200)
    expect(response.body.event).toMatchObject({ id: event.id, eventCode: event.eventCode, name: 'Test concert',
      ticketPrice: 25.5, availableSeats: 20 })
    expect(await database.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      name: 'Test concert', ticketPrice: 2550, availableSeats: 20 })
    expect((await database.booking.findUniqueOrThrow({ where: { id: booking.id } })).totalPrice).toBe(2468)
  })

  it('returns 404 for a missing event', async () => {
    const body = updateInput()
    expect((await request(application).put('/api/events/missing-event').set('Authorization', admin).send(body)).status).toBe(404)
  })

  it('rejects duplicate codes and invalid updates without changing stored values', async () => {
    const event = await storedEvent()
    const other = await storedEvent()
    const body = updateInput()
    const duplicate = await request(application).put(`/api/events/${event.id}`).set('Authorization', admin)
      .send({ ...body, eventCode: other.eventCode.toLowerCase() })
    expect(duplicate.status).toBe(409)
    for (const change of [{ name: ' ' }, { ticketPrice: 0.001 }, { id: 'client-id' }, { availableSeats: 100 }]) {
      expect((await request(application).put(`/api/events/${event.id}`).set('Authorization', admin)
        .send({ ...body, ...change })).status).toBe(400)
    }
    expect(await database.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      name: 'Before', eventCode: event.eventCode, ticketPrice: 1234, availableSeats: 20 })
  })

  it('requires authentication and ADMIN role', async () => {
    const event = await storedEvent()
    const body = updateInput()
    expect((await request(application).put(`/api/events/${event.id}`).send(body)).status).toBe(401)
    expect((await request(application).put(`/api/events/${event.id}`).set('Authorization', customer).send(body)).status).toBe(403)
    expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).name).toBe('Before')
  })
})

describe('DELETE /api/events/:id', () => {
  async function storedEvent() {
    return database.event.create({ data: { eventCode: eventCode(), name: 'Delete target', venue: 'Hall',
      category: 'Music', dateTime: new Date('2030-06-01T18:30:00.000Z'), ticketPrice: 1234, availableSeats: 20 } })
  }

  it('deletes an unbooked event and returns an empty 204 response', async () => {
    const event = await storedEvent()
    const response = await request(application).delete(`/api/events/${event.id}`).set('Authorization', admin)
    expect(response.status).toBe(204)
    expect(response.text).toBe('')
    expect(await database.event.findUnique({ where: { id: event.id } })).toBeNull()
  })

  it('returns 404 for a missing event', async () => {
    expect((await request(application).delete('/api/events/missing-event').set('Authorization', admin)).status).toBe(404)
  })

  it('removes a booked event from active views while preserving history and cancellation', async () => {
    const event = await storedEvent()
    const booked = await request(application).post(`/api/events/${event.id}/book`)
      .set('Authorization', customer).send({ tickets: 1 })
    expect(booked.status).toBe(201)
    const bookingId = booked.body.booking.id
    const response = await request(application).delete(`/api/events/${event.id}`).set('Authorization', admin)
    expect(response.status).toBe(204)
    expect(await database.event.findUnique({ where: { id: event.id } })).toMatchObject({ deletedAt: expect.any(Date) })
    for (const path of ['/api/events', '/api/events/search', '/api/admin/events']) {
      const listed = await request(application).get(path).set('Authorization', path.startsWith('/api/admin') ? admin : customer)
      expect(listed.body.events.some((item: { id: string }) => item.id === event.id)).toBe(false)
    }
    expect((await request(application).get(`/api/events/${event.id}`).set('Authorization', customer)).status).toBe(404)
    expect((await request(application).post(`/api/events/${event.id}/book`).set('Authorization', customer).send({ tickets: 1 })).status).toBe(404)
    expect((await request(application).put(`/api/events/${event.id}`).set('Authorization', admin).send(updateInput())).status).toBe(404)
    expect((await request(application).post(`/api/events/${event.id}/add-seats`).set('Authorization', admin).send({ seats: 1 })).status).toBe(404)
    expect((await request(application).delete(`/api/events/${event.id}`).set('Authorization', admin)).status).toBe(404)
    const history = await request(application).get('/api/bookings/me').set('Authorization', customer)
    expect(history.body.bookings.some((item: { id: string }) => item.id === bookingId)).toBe(true)
    const cancelled = await request(application).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', customer)
    expect(cancelled.status).toBe(200)
    expect(cancelled.body.booking.status).toBe('cancelled')
    expect((await database.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(20)
  })

  it('requires authentication and ADMIN role without deleting the event', async () => {
    const event = await storedEvent()
    expect((await request(application).delete(`/api/events/${event.id}`)).status).toBe(401)
    expect((await request(application).delete(`/api/events/${event.id}`).set('Authorization', customer)).status).toBe(403)
    expect(await database.event.findUnique({ where: { id: event.id } })).not.toBeNull()
  })
})
