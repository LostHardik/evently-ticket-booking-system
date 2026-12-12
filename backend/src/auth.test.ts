import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app.js'

if (existsSync('.env')) process.loadEnvFile('.env')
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
