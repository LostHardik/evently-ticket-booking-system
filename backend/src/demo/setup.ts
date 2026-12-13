import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { PrismaClient } from '@prisma/client'
import { seedDemo } from './seed.js'
import { demoUrl } from './database.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const url = demoUrl()
const require = createRequire(import.meta.url)
execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url }, stdio: 'inherit',
})

const demo = new PrismaClient({ datasourceUrl: url })
try {
  await seedDemo(demo, process.argv.includes('--reset'))
  console.log('Evently demo accounts and events are ready.')
} finally {
  await demo.$disconnect()
}
