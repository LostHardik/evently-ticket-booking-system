import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { PrismaClient } from '@prisma/client'
import { demoUrl } from './database.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const url = demoUrl()
const require = createRequire(import.meta.url)
execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url }, stdio: 'inherit',
})

const samples = [
  ['NEON', 'Neon Nights Music Festival', 'Jio World Garden, Mumbai', 'Concert', 1499, 45],
  ['TECH', 'India Tech Summit', 'Convention Centre, Bengaluru', 'Conference', 999, 4],
  ['LAUGH', 'Stand-Up Saturday', 'The Comedy Club, Pune', 'Comedy', 499, 0],
  ['CUP', 'City Cricket Championship', 'City Stadium, Ahmedabad', 'Sports', 799, 120],
  ['PLAY', 'The Midnight Play', 'Kamani Auditorium, Delhi', 'Theatre', 599, 18],
  ['LENS', 'Creative Photography Workshop', 'Studio 12, Jaipur', 'Workshop', 699, 3],
  ['WAVE', 'Electronic Music Carnival', 'Candolim Beach, Goa', 'Festival', 1999, 60],
  ['TASTE', 'Hyderabad Food Festival', 'People’s Plaza, Hyderabad', 'Food', 299, 84],
  ['JAZZ', 'Riverside Jazz', 'Riverfront Park, Kolkata', 'Jazz', 899, 26],
] as const

const demo = new PrismaClient({ datasourceUrl: url })
try {
  const saturday = new Date()
  saturday.setUTCDate(saturday.getUTCDate() + 13 - saturday.getUTCDay())
  saturday.setUTCHours(13, 30, 0, 0)
  await demo.$transaction(async db => {
    const [schema] = await db.$queryRaw<{ name: string }[]>`SELECT current_schema() AS name`
    if (schema.name !== 'evently_demo') throw new Error('Refusing to seed outside the demo schema.')
    if (process.argv.includes('--reset')) {
      await db.booking.deleteMany()
      await db.event.deleteMany()
    }
    // These identities have no password login. Only the demo endpoint issues their tokens.
    await db.user.createMany({ data: [
      { id: 'demo-user', name: 'Demo User', email: 'user@demo.invalid', passwordHash: '!', role: 'USER' },
      { id: 'demo-admin', name: 'Demo Admin', email: 'admin@demo.invalid', passwordHash: '!', role: 'ADMIN' },
    ], skipDuplicates: true })
    await db.event.createMany({
      data: samples.map(([eventCode, name, venue, category, price, availableSeats], index) => {
        const dateTime = new Date(saturday)
        dateTime.setUTCDate(saturday.getUTCDate() + (index - 2) * 2)
        return { eventCode, name, venue, category, dateTime, ticketPrice: price * 100, availableSeats }
      }),
      skipDuplicates: true,
    })
  })
  console.log('Evently demo accounts and events are ready.')
} finally {
  await demo.$disconnect()
}
