import type { PrismaClient } from '@prisma/client'

const samples = [
  ['NEON', 'Neon Nights Music Festival', 'Jio World Garden, Mumbai', 'Concert', 1499, 45, 'concert'],
  ['TECH', 'India Tech Summit', 'Convention Centre, Bengaluru', 'Conference', 999, 4, 'conference'],
  ['LAUGH', 'Stand-Up Saturday', 'The Comedy Club, Pune', 'Comedy', 499, 0, 'comedy'],
  ['CUP', 'City Cricket Championship', 'City Stadium, Ahmedabad', 'Sports', 799, 120, 'cricket'],
  ['PLAY', 'The Midnight Play', 'Kamani Auditorium, Delhi', 'Theatre', 599, 18, 'theatre'],
  ['LENS', 'Creative Photography Workshop', 'Studio 12, Jaipur', 'Workshop', 699, 3, 'workshop'],
  ['WAVE', 'Electronic Music Carnival', 'Candolim Beach, Goa', 'Festival', 1999, 60, 'festival'],
  ['TASTE', 'Hyderabad Food Festival', 'People’s Plaza, Hyderabad', 'Food', 299, 84, 'food'],
  ['JAZZ', 'Riverside Jazz', 'Riverfront Park, Kolkata', 'Jazz', 899, 26, 'jazz'],
] as const

export async function seedDemo(demo: PrismaClient, reset: boolean) {
  const saturday = new Date()
  saturday.setUTCDate(saturday.getUTCDate() + 13 - saturday.getUTCDay())
  saturday.setUTCHours(13, 30, 0, 0)
  await demo.$transaction(async db => {
    const [schema] = await db.$queryRaw<{ name: string }[]>`SELECT current_schema() AS name`
    if (schema.name !== 'evently_demo') throw new Error('Refusing to seed outside the demo schema.')
    if (reset) {
      await db.booking.deleteMany()
      await db.event.deleteMany()
    }
    // These identities have no password login. Only the demo endpoint issues their tokens.
    await db.user.createMany({ data: [
      { id: 'demo-user', name: 'Demo User', email: 'user@demo.invalid', passwordHash: '!', role: 'USER' },
      { id: 'demo-admin', name: 'Demo Admin', email: 'admin@demo.invalid', passwordHash: '!', role: 'ADMIN' },
    ], skipDuplicates: true })
    await db.event.createMany({
      data: samples.map(([eventCode, name, venue, category, price, availableSeats, cover], index) => {
        const dateTime = new Date(saturday)
        dateTime.setUTCDate(saturday.getUTCDate() + (index - 2) * 2)
        return { eventCode, name, venue, category, dateTime, ticketPrice: price * 100, availableSeats,
          coverImage: `/events/${cover}.webp` }
      }),
      skipDuplicates: true,
    })
  })
}
