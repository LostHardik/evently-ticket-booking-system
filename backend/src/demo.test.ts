import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from './app.js'
import { signAccessToken } from './auth/token.js'
import { seedDemo } from './demo/seed.js'

const url = new URL(process.env.TEST_DATABASE_URL!)
if (!url.pathname.endsWith('_test') || url.pathname === new URL(process.env.DATABASE_URL!).pathname) {
  throw new Error('Demo tests require the separate PostgreSQL test database.')
}
process.env.JWT_SECRET = randomBytes(48).toString('hex')
const normal = new PrismaClient({ datasourceUrl: url.href })
const sandbox = new URL(url)
sandbox.searchParams.set('schema', 'evently_demo')
const demo = new PrismaClient({ datasourceUrl: sandbox.href })
const app = createApp(undefined, normal, demo)

beforeAll(() => {
  execFileSync(process.execPath, ['--import', 'tsx', 'src/demo/setup.ts', '--reset'], {
    env: { ...process.env, DATABASE_URL: url.href }, stdio: 'pipe',
  })
}, 60000)

afterAll(async () => { await Promise.all([normal.$disconnect(), demo.$disconnect()]) })

async function login(role: 'USER' | 'ADMIN') {
  const result = await request(app).post('/demo/api/auth/login').send({ role }).expect(200)
  expect(result.body.user.role).toBe(role)
  expect(result.body.user).not.toHaveProperty('passwordHash')
  return { id: result.body.user.id, auth: `Bearer ${result.body.accessToken}` }
}

it('only enables the two fixed identities in the demo app', async () => {
  await request(createApp(undefined, normal)).post('/demo/api/auth/login').send({ role: 'ADMIN' }).expect(404)
  await request(app).post('/demo/api/auth/login').send({ role: 'OWNER' }).expect(400)
  await request(app).post('/demo/api/auth/login').send({ role: 'ADMIN', email: 'another@example.test' }).expect(400)
  await request(app).post('/demo/api/auth/register').send({}).expect(404)
  await request(app).get('/demo/api/events').expect(401)
})

it('rejects seeding outside the dedicated demo schema', async () => {
  await expect(seedDemo(normal, false)).rejects.toThrow('outside the demo schema')
})

it('rejects tokens crossing the boundary even with the same subject', async () => {
  const admin = await login('ADMIN')
  await request(app).get('/api/admin/events').set('Authorization', admin.auth).expect(401)
  await request(app).post('/api/events').set('Authorization', admin.auth).send({}).expect(401)
  await request(app).get('/api/bookings/me').set('Authorization', admin.auth).expect(401)
  await request(app).get('/demo/api/admin/events').set('Authorization', `Bearer ${signAccessToken(admin.id)}`).expect(401)
})

it('loads future samples and exercises real booking, admin and reset flows in isolation', async () => {
  const user = await login('USER')
  const admin = await login('ADMIN')
  const result = await request(app).get('/demo/api/events').set('Authorization', user.auth).expect(200)
  const events = result.body.events as { id: string, availableSeats: number, dateTime: string }[]
  expect(events.length).toBeGreaterThanOrEqual(8)
  expect(events).toContainEqual(expect.objectContaining({ eventCode: 'CUP', coverImage: '/events/cricket.webp' }))
  expect(events.every(event => Date.parse(event.dateTime) > Date.now())).toBe(true)
  expect(events.some(event => event.availableSeats === 0)).toBe(true)
  expect(events.some(event => event.availableSeats > 0 && event.availableSeats <= 5)).toBe(true)
  const event = events.find(item => item.availableSeats > 10)!
  const path = `/demo/api/events/${event.id}`
  expect(await normal.event.findUnique({ where: { id: event.id } })).toBeNull()
  await request(app).post(path + '/add-seats').set('Authorization', user.auth).send({ seats: 1 }).expect(403)
  const booked = await request(app).post(path + '/book').set('Authorization', user.auth).send({ tickets: 2 }).expect(201)
  const added = await request(app).post(path + '/add-seats').set('Authorization', admin.auth).send({ seats: 1 }).expect(200)
  expect(added.body.event.availableSeats).toBe(event.availableSeats - 1)
  await request(app).post(`/demo/api/bookings/${booked.body.booking.id}/cancel`).set('Authorization', user.auth).expect(200)
  await seedDemo(demo, false)
  expect(await demo.event.count()).toBe(events.length)
  expect(await demo.booking.count()).toBe(1)
  await seedDemo(demo, true)
  expect(await demo.booking.count()).toBe(0)
  expect(await demo.event.count()).toBe(events.length)
})
