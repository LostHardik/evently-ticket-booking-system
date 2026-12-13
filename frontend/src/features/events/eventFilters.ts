import type { Event } from './event.types'

export interface EventFilters {
  search: string
  category: string
  venue: string
  startDate: string
  endDate: string
  minPrice: string
  maxPrice: string
}

export const emptyFilters: EventFilters = {
  search: '', category: '', venue: '', startDate: '', endDate: '', minPrice: '', maxPrice: '',
}

export interface FilterErrors {
  date?: string
  price?: string
}

function parsePrice(value: string): number | undefined {
  return value.trim() === '' ? undefined : Number(value)
}

export function getCategories(events: Event[]): string[] {
  return [...new Set(events.map((event) => event.category))].sort((a, b) => a.localeCompare(b))
}

export function getEventResults(events: Event[], filters: EventFilters): { events: Event[], errors: FilterErrors } {
  const errors: FilterErrors = {}
  const minPrice = parsePrice(filters.minPrice)
  const maxPrice = parsePrice(filters.maxPrice)

  if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
    errors.date = 'End date must be on or after start date.'
  }
  if ([minPrice, maxPrice].some((price) => price !== undefined && (!Number.isFinite(price) || price < 0))) {
    errors.price = 'Enter a valid non-negative price.'
  } else if (minPrice !== undefined && maxPrice !== undefined && maxPrice < minPrice) {
    errors.price = 'Maximum price must be at least the minimum price.'
  }

  if (errors.date || errors.price) return { events, errors }

  const search = filters.search.trim().toLocaleLowerCase()
  const venue = filters.venue.trim().toLocaleLowerCase()

  return {
    events: events.filter((event) => {
      const eventDate = new Date(event.dateTime).toISOString().slice(0, 10)
      return (!search || event.name.toLocaleLowerCase().includes(search))
        && (!venue || event.venue.toLocaleLowerCase().includes(venue))
        && (!filters.category || event.category === filters.category)
        && (!filters.startDate || eventDate >= filters.startDate)
        && (!filters.endDate || eventDate <= filters.endDate)
        && (minPrice === undefined || event.ticketPrice >= minPrice)
        && (maxPrice === undefined || event.ticketPrice <= maxPrice)
    }),
    errors,
  }
}
