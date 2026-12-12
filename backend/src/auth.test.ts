import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { authenticate, requireAdmin } from './auth/middleware.js'
import { tokenConfiguration } from './auth/token.js'

if (existsSync('.env')) process.loadEnvFile('.env')
process.env.JWT_SECRET = randomBytes(48).toString('base64url')
process.env.JWT_EXPIRES_IN = '1h'
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl
  || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Authentication tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const userIds: string[] = []
const application = createApp(undefined, database)
const email = () => `${randomUUID()}@example.test`

beforeAll(async () => {
  await database.$connect()
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`
  expect(rows[0].name).toBe(decodeURIComponent(new URL(testUrl).pathname.slice(1)))
})

afterAll(async () => {
  try {
    if (userIds.length) await database.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await database.$disconnect()
  }
})

describe('POST /api/auth/register', () => {
  it('creates a USER with normalized details and a verifiable hash, without exposing the hash', async () => {
    const address = email()
    const response = await request(application).post('/api/auth/register').send({
      name: '  Test Person  ', email: `  ${address.toUpperCase()}  `, password: ' secret passphrase ',
    })
    expect(response.status).toBe(201)
    expect(response.body.user).toMatchObject({ name: 'Test Person', email: address, role: 'USER' })
    expect(response.body.user.id).toEqual(expect.any(String))
    expect(JSON.stringify(response.body)).not.toContain('passwordHash')
    expect(JSON.stringify(response.body)).not.toContain('secret passphrase')
    userIds.push(response.body.user.id)

    const stored = await database.user.findUniqueOrThrow({ where: { id: response.body.user.id } })
    expect(stored.passwordHash).not.toBe(' secret passphrase ')
    expect(await bcrypt.compare(' secret passphrase ', stored.passwordHash)).toBe(true)
  })

  it.each([
    [{}, 'missing fields'],
    [{ name: 5, email: 'a@example.test', password: 'password123' }, 'non-string name'],
    [{ name: ' ', email: 'a@example.test', password: 'password123' }, 'blank name'],
    [{ name: 'Test', email: 'invalid', password: 'password123' }, 'invalid email'],
    [{ name: 'Test', email: 5, password: 'password123' }, 'non-string email'],
    [{ name: 'Test', email: 'a@example.test', password: 5 }, 'non-string password'],
    [{ name: 'Test', email: 'a@example.test', password: 'short' }, 'short password'],
    [{ name: 'Test', email: 'a@example.test', password: '😀'.repeat(19) }, 'password over 72 bytes'],
    [{ name: 'Test', email: 'a@example.test', password: 'password123', role: 'ADMIN' }, 'public admin role'],
  ])('rejects %s (%s)', async (body, _reason) => {
    const response = await request(application).post('/api/auth/register').send(body)
    expect(response.status).toBe(400)
  })

  it('rejects duplicate email after normalization', async () => {
    const address = email()
    const first = await request(application).post('/api/auth/register').send({ name: 'First', email: address, password: 'password123' })
    expect(first.status).toBe(201)
    userIds.push(first.body.user.id)
    const second = await request(application).post('/api/auth/register').send({ name: 'Second', email: address.toUpperCase(), password: 'password456' })
    expect(second.status).toBe(409)
    expect(second.body.error.code).toBe('EMAIL_EXISTS')
  })
})

describe('POST /api/auth/login', () => {
  async function registeredUser() {
    const address = email()
    const password = ' login password '
    const response = await request(application).post('/api/auth/register').send({ name: 'Login user', email: address, password })
    expect(response.status).toBe(201)
    userIds.push(response.body.user.id)
    return { user: response.body.user, address, password }
  }

  it('returns a safe user and a signed HS256 token with a one-hour expiration', async () => {
    const { user, address, password } = await registeredUser()
    const response = await request(application).post('/api/auth/login').send({ email: address.toUpperCase(), password })
    expect(response.status).toBe(200)
    expect(response.body.user).toEqual(user)
    expect(JSON.stringify(response.body)).not.toContain('passwordHash')
    expect(JSON.stringify(response.body)).not.toContain(password)
    const decoded = jwt.verify(response.body.accessToken, process.env.JWT_SECRET!, { algorithms: ['HS256'] })
    expect(decoded).toMatchObject({ sub: user.id })
    if (typeof decoded === 'string' || !decoded.iat || !decoded.exp) throw new Error('Missing JWT timestamps')
    expect(decoded.exp - decoded.iat).toBe(3600)
  })

  it('returns the same error for an unknown email and an incorrect password', async () => {
    const { address } = await registeredUser()
    const incorrect = await request(application).post('/api/auth/login').send({ email: address, password: 'incorrect password' })
    const unknown = await request(application).post('/api/auth/login').send({ email: email(), password: 'incorrect password' })
    expect(incorrect.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(incorrect.body).toEqual(unknown.body)
  })

  it.each([{}, { email: 'invalid', password: 'password123' }, { email: 'a@example.test' }, { email: 'a@example.test', password: 5 }])('rejects malformed login input', async (body) => {
    const response = await request(application).post('/api/auth/login').send(body)
    expect(response.status).toBe(400)
  })
})

describe('authentication and administrator middleware', () => {
  const protectedApplication = createApp((app) => {
    app.get('/__test/customer', authenticate(database), (request, response) => response.json({ user: request.authenticatedUser }))
    app.get('/__test/admin', authenticate(database), requireAdmin, (request, response) => response.json({ user: request.authenticatedUser }))
  }, database)

  async function account(role: 'USER' | 'ADMIN') {
    const user = await database.user.create({ data: {
      name: 'Protected user', email: email(), passwordHash: await bcrypt.hash('password123', 4), role,
    } })
    userIds.push(user.id)
    return user
  }

  const tokenFor = (subject: string) => jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject, expiresIn: '1h' })

  it('accepts a valid Bearer token and attaches safe user information', async () => {
    const user = await account('USER')
    const response = await request(protectedApplication).get('/__test/customer').set('Authorization', `Bearer ${tokenFor(user.id)}`)
    expect(response.status).toBe(200)
    expect(response.body.user).toEqual({ id: user.id, name: user.name, email: user.email, role: 'USER' })
    expect(JSON.stringify(response.body)).not.toContain('passwordHash')
  })

  it.each([undefined, 'Bearer', 'Basic abc', 'Bearer token extra'])('rejects a missing or malformed header', async (header) => {
    const requestBuilder = request(protectedApplication).get('/__test/customer')
    const response = await (header ? requestBuilder.set('Authorization', header) : requestBuilder)
    expect(response.status).toBe(401)
  })

  it('rejects an invalid signature, expired token, and unsigned token', async () => {
    const user = await account('USER')
    const invalid = jwt.sign({}, randomBytes(48), { algorithm: 'HS256', subject: user.id, expiresIn: '1h' })
    const expired = jwt.sign({}, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: user.id, expiresIn: -1 })
    const unsigned = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id })).toString('base64url')}.`
    for (const token of [invalid, expired, unsigned]) {
      expect((await request(protectedApplication).get('/__test/customer').set('Authorization', `Bearer ${token}`)).status).toBe(401)
    }
  })

  it('rejects a missing user and an invalid token subject', async () => {
    const missing = tokenFor(randomUUID())
    const invalidSubject = jwt.sign({ sub: 5 }, process.env.JWT_SECRET!, { algorithm: 'HS256', expiresIn: '1h' })
    for (const token of [missing, invalidSubject]) {
      expect((await request(protectedApplication).get('/__test/customer').set('Authorization', `Bearer ${token}`)).status).toBe(401)
    }
  })

  it('rejects USER accounts on an admin route and unauthenticated admin requests', async () => {
    const user = await account('USER')
    expect((await request(protectedApplication).get('/__test/admin')).status).toBe(401)
    expect((await request(protectedApplication).get('/__test/admin').set('Authorization', `Bearer ${tokenFor(user.id)}`)).status).toBe(403)
    expect((await request(protectedApplication).get('/__test/admin?role=ADMIN').set('Authorization', `Bearer ${tokenFor(user.id)}`)).status).toBe(403)
  })

  it('allows ADMIN and responds to a later database role change', async () => {
    const user = await account('ADMIN')
    const token = tokenFor(user.id)
    expect((await request(protectedApplication).get('/__test/admin').set('Authorization', `Bearer ${token}`)).status).toBe(200)
    await database.user.update({ where: { id: user.id }, data: { role: 'USER' } })
    expect((await request(protectedApplication).get('/__test/admin').set('Authorization', `Bearer ${token}`)).status).toBe(403)
  })
})

describe('JWT configuration', () => {
  it('rejects a missing or short secret without using a fallback', () => {
    const original = process.env.JWT_SECRET
    try {
      delete process.env.JWT_SECRET
      expect(tokenConfiguration).toThrow(/JWT_SECRET/)
      process.env.JWT_SECRET = 'short'
      expect(tokenConfiguration).toThrow(/JWT_SECRET/)
    } finally {
      process.env.JWT_SECRET = original
    }
  })

  it('rejects an invalid or nonpositive token lifetime', () => {
    const original = process.env.JWT_EXPIRES_IN
    try {
      for (const duration of ['0h', 'forever', '-1h']) {
        process.env.JWT_EXPIRES_IN = duration
        expect(tokenConfiguration).toThrow(/JWT_EXPIRES_IN/)
      }
    } finally {
      process.env.JWT_EXPIRES_IN = original
    }
  })
})
