import { describe, expect, it } from 'vitest'
import { getCategories, getEventResults, type EventFilters } from './eventFilters'
import type { Event } from './event.types'

const events: Event[] = [
  { id: '1', eventCode: 'A', name: 'Jazz Night', venue: 'River Hall', category: 'Music', dateTime: '2026-06-01T20:00:00+05:30', ticketPrice: 0, availableSeats: 5 },
  { id: '2', eventCode: 'B', name: 'Art Fair', venue: 'Central Gallery', category: 'Arts', dateTime: '2026-06-15T11:00:00+05:30', ticketPrice: 250, availableSeats: 8 },
  { id: '3', eventCode: 'C', name: 'Rock Concert', venue: 'River Hall', category: 'Music', dateTime: '2026-06-30T19:00:00+05:30', ticketPrice: 500, availableSeats: 2 },
]
const blank: EventFilters = { search: '', category: '', venue: '', startDate: '', endDate: '', minPrice: '', maxPrice: '' }
const ids = (filters: Partial<EventFilters>) => getEventResults(events, { ...blank, ...filters }).events.map((event) => event.id)

describe('event filtering', () => {
  it('searches event names without case or surrounding whitespace sensitivity', () => {
    expect(ids({ search: '  JAZZ  ' })).toEqual(['1'])
    expect(ids({ search: '   ' })).toEqual(['1', '2', '3'])
  })

  it('matches partial venue names without case sensitivity', () => {
    expect(ids({ venue: '  river  ' })).toEqual(['1', '3'])
  })

  it('derives unique categories from the supplied events', () => {
    expect(getCategories(events)).toEqual(['Arts', 'Music'])
    expect(ids({ category: 'Music' })).toEqual(['1', '3'])
    expect(ids({ category: '' })).toEqual(['1', '2', '3'])
  })

  it('supports inclusive start, end, and combined calendar date boundaries', () => {
    expect(ids({ startDate: '2026-06-15' })).toEqual(['2', '3'])
    expect(ids({ endDate: '2026-06-15' })).toEqual(['1', '2'])
    expect(ids({ startDate: '2026-06-01', endDate: '2026-06-30' })).toEqual(['1', '2', '3'])
  })

  it('uses the UTC calendar date when an ISO offset crosses midnight', () => {
    const overnight = [{ ...events[0], dateTime: '2026-06-01T00:30:00+05:30' }]
    expect(getEventResults(overnight, { ...blank, endDate: '2026-05-31' }).events).toEqual(overnight)
    expect(getEventResults(overnight, { ...blank, startDate: '2026-06-01' }).events).toEqual([])
  })

  it('supports inclusive minimum, maximum, and zero-price boundaries', () => {
    expect(ids({ minPrice: '250' })).toEqual(['2', '3'])
    expect(ids({ maxPrice: '250' })).toEqual(['1', '2'])
    expect(ids({ minPrice: '0', maxPrice: '0' })).toEqual(['1'])
  })

  it('reports an invalid date range and does not apply it', () => {
    const result = getEventResults(events, { ...blank, startDate: '2026-06-30', endDate: '2026-06-01' })
    expect(result.errors.date).toMatch(/end date must be on or after/i)
    expect(result.events).toEqual(events)
  })

  it.each(['-1', 'abc', 'Infinity'])('rejects invalid minimum prices: %s', (minPrice) => {
    const result = getEventResults(events, { ...blank, minPrice })
    expect(result.errors.price).toMatch(/valid non-negative price/i)
    expect(result.events).toEqual(events)
  })

  it('reports an inverted price range and does not apply it', () => {
    const result = getEventResults(events, { ...blank, minPrice: '500', maxPrice: '250' })
    expect(result.errors.price).toMatch(/maximum price must be at least/i)
    expect(result.events).toEqual(events)
  })

  it('combines all active filters with AND conditions', () => {
    expect(ids({ search: 'rock', venue: 'river', category: 'Music', startDate: '2026-06-30', endDate: '2026-06-30', minPrice: '500', maxPrice: '500' })).toEqual(['3'])
    expect(ids({ search: 'rock', venue: 'gallery' })).toEqual([])
  })
})
