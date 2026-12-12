import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'

if (existsSync('.env')) process.loadEnvFile('.env')

const developmentUrl = process.env.DATABASE_URL
const testUrl = process.env.TEST_DATABASE_URL
if (!developmentUrl || !testUrl) throw new Error('Set DATABASE_URL and TEST_DATABASE_URL.')

const developmentDatabase = new URL(developmentUrl)
const testDatabase = new URL(testUrl)
if (!['postgresql:', 'postgres:'].includes(testDatabase.protocol)
  || !decodeURIComponent(testDatabase.pathname.slice(1)).endsWith('_test')
  || (developmentDatabase.host === testDatabase.host && developmentDatabase.pathname === testDatabase.pathname)) {
  throw new Error('TEST_DATABASE_URL must point to a separate PostgreSQL database ending in _test.')
}

const require = createRequire(import.meta.url)
const prismaCli = require.resolve('prisma/build/index.js')
const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, DATABASE_URL: testUrl },
  stdio: 'inherit',
})

process.exit(result.status ?? 1)
