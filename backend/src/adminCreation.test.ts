import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAdministrator } from './auth/createAdmin.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl
  || !new URL(testUrl).pathname.endsWith('_test')
  || new URL(developmentUrl).pathname === new URL(testUrl).pathname) {
  throw new Error('Administrator tests require a separate PostgreSQL _test database.')
}

const database = new PrismaClient({ datasources: { db: { url: testUrl } } })
const userIds: string[] = []
const address = () => `${randomUUID()}@example.test`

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

describe('local administrator creation', () => {
  it('creates an ADMIN with normalized details and a hash, returning no password data', async () => {
    const email = address()
    const password = ' admin password '
    const admin = await createAdministrator(database, { name: '  Local Admin  ', email: email.toUpperCase(), password })
    userIds.push(admin.id)
    expect(admin).toMatchObject({ name: 'Local Admin', email, role: 'ADMIN' })
    expect(JSON.stringify(admin)).not.toContain('passwordHash')
    const stored = await database.user.findUniqueOrThrow({ where: { id: admin.id } })
    expect(await bcrypt.compare(password, stored.passwordHash)).toBe(true)
  })

  it.each([
    { name: '', email: 'a@example.test', password: 'password123' },
    { name: 'Admin', email: 'invalid', password: 'password123' },
    { name: 'Admin', email: 'a@example.test', password: 'short' },
    { name: 'Admin', email: 'a@example.test', password: '😀'.repeat(19) },
  ])('rejects invalid credentials', async (input) => {
    await expect(createAdministrator(database, input)).rejects.toThrow()
  })

  it('rejects a duplicate email without promoting an existing USER', async () => {
    const email = address()
    const user = await database.user.create({ data: {
      name: 'Existing user', email, passwordHash: await bcrypt.hash('password123', 4), role: 'USER',
    } })
    userIds.push(user.id)
    await expect(createAdministrator(database, { name: 'Attempted admin', email: email.toUpperCase(), password: 'password123' }))
      .rejects.toThrow(/already registered/i)
    expect((await database.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe('USER')
  })
})
