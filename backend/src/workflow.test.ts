import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createAdministrator } from './auth/createAdmin.js'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.JWT_SECRET = randomBytes(48).toString('base64url')
process.env.JWT_EXPIRES_IN = '1h'
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Workflow verification requires a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const application = createApp(undefined, database)
const prefix = `B9-${randomUUID()}`.toUpperCase()
const email = (role: string) => `${role}-${prefix.toLowerCase()}@example.test`
let customerId: string
let adminId: string

beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
})

afterAll(async () => {
  try {
    await database.booking.deleteMany({ where: { event: { eventCode: { startsWith: prefix } } } })
    await database.event.deleteMany({ where: { eventCode: { startsWith: prefix } } })
    if (customerId) await database.user.delete({ where: { id: customerId } })
    if (adminId) await database.user.delete({ where: { id: adminId } })
  } finally { await database.$disconnect() }
})

it('runs the customer and administrator HTTP workflow against isolated PostgreSQL', async () => {
  const password = 'test-pass-123'
  const registration = await request(application).post('/api/auth/register').send({ name: 'Test Customer', email: email('customer'), password })
  expect(registration.status).toBe(201)
  customerId = registration.body.user.id
  const administrator = await createAdministrator(database, { name: 'Test Administrator', email: email('admin'), password })
  adminId = administrator.id
  const customerLogin = await request(application).post('/api/auth/login').send({ email: email('customer'), password })
  const adminLogin = await request(application).post('/api/auth/login').send({ email: email('admin'), password })
  expect(customerLogin.status).toBe(200)
  expect(adminLogin.status).toBe(200)
  const customer = `Bearer ${customerLogin.body.accessToken}`
  const admin = `Bearer ${adminLogin.body.accessToken}`
  expect((await request(application).post('/api/events').set('Authorization', customer).send({})).status).toBe(403)
  const dateTime = '2099-06-01T18:00:00.000Z'
  const eventInput = { eventCode: `${prefix}-MAIN`, name: 'B9 Concert', venue: 'Test Hall', category: 'Music', dateTime, ticketPrice: 12.34, availableSeats: 5 }
  const created = await request(application).post('/api/events').set('Authorization', admin).send(eventInput)
  expect(created.status).toBe(201)
  const eventId: string = created.body.event.id
  const list = await request(application).get('/api/events').set('Authorization', customer)
  expect(list.body.events.some((event: { id: string }) => event.id === eventId)).toBe(true)
  const search = await request(application).get('/api/events/search').set('Authorization', customer)
    .query({ name: 'B9 Concert', venue: 'Test Hall', category: 'Music', fromDate: '2099-06-01', toDate: '2099-06-01', minPrice: '12.34', maxPrice: '12.34' })
  expect(search.body.events.map((event: { id: string }) => event.id)).toContain(eventId)
  expect((await request(application).get(`/api/events/${eventId}`).set('Authorization', customer)).body.event.availableSeats).toBe(5)
  const booked = await request(application).post(`/api/events/${eventId}/book`).set('Authorization', customer).send({ tickets: 2 })
  expect(booked.status).toBe(201)
  expect(booked.body.booking.totalPrice).toBe(24.68)
  const bookingId: string = booked.body.booking.id
  expect((await request(application).get(`/api/events/${eventId}`).set('Authorization', customer)).body.event.availableSeats).toBe(3)
  expect((await request(application).get('/api/bookings/me').set('Authorization', customer)).body.bookings.some((booking: { id: string }) => booking.id === bookingId)).toBe(true)
  const cancelled = await request(application).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', customer)
  expect(cancelled.body.booking.status).toBe('cancelled')
  expect((await request(application).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', customer)).status).toBe(409)
  expect((await request(application).get(`/api/events/${eventId}`).set('Authorization', customer)).body.event.availableSeats).toBe(5)
  const added = await request(application).post(`/api/events/${eventId}/add-seats`).set('Authorization', admin).send({ seats: 4 })
  expect(added.body.event.availableSeats).toBe(9)
  const updated = await request(application).put(`/api/events/${eventId}`).set('Authorization', admin)
    .send({ eventCode: eventInput.eventCode, name: 'Updated Concert', venue: eventInput.venue, category: eventInput.category, dateTime, ticketPrice: 15 })
  expect(updated.body.event.availableSeats).toBe(9)
  expect(updated.body.event.name).toBe('Updated Concert')
  expect((await request(application).delete(`/api/events/${eventId}`).set('Authorization', admin)).status).toBe(204)
  expect((await request(application).get(`/api/events/${eventId}`).set('Authorization', customer)).status).toBe(404)
  expect((await request(application).get('/api/admin/events').set('Authorization', admin)).body.events.some((event: { id: string }) => event.id === eventId)).toBe(false)
  expect((await request(application).get('/api/bookings/me').set('Authorization', customer)).body.bookings.some((booking: { id: string }) => booking.id === bookingId)).toBe(true)
  const disposable = await request(application).post('/api/events').set('Authorization', admin)
    .send({ ...eventInput, eventCode: `${prefix}-DELETE` })
  expect((await request(application).delete(`/api/events/${disposable.body.event.id}`).set('Authorization', admin)).status).toBe(204)
  expect((await request(application).get('/api/admin/events').set('Authorization', customer)).status).toBe(403)
  expect((await request(application).get('/api/bookings/me').set('Authorization', 'Bearer invalid')).status).toBe(401)
  const secondConnection = new PrismaClient({ datasources: { db: { url: testUrl } } })
  try {
    expect((await secondConnection.event.findUnique({ where: { id: eventId } }))?.availableSeats).toBe(9)
    expect((await secondConnection.event.findUnique({ where: { id: eventId } }))?.deletedAt).toBeInstanceOf(Date)
    expect((await secondConnection.booking.findUnique({ where: { id: bookingId } }))?.status).toBe('CANCELLED')
  } finally { await secondConnection.$disconnect() }
}, 15_000)
