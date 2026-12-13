import type { Event } from './event.types'

const covers = new Map([
  ['concert', 'concert'], ['music', 'concert'], ['conference', 'conference'],
  ['comedy', 'comedy'], ['sports', 'cricket'], ['cricket', 'cricket'],
  ['theatre', 'theatre'], ['theater', 'theatre'], ['workshop', 'workshop'],
  ['festival', 'festival'], ['food', 'food'], ['jazz', 'jazz'],
])

export function eventCover(category: string) {
  return `/events/${covers.get(category.trim().toLowerCase()) ?? 'venue'}.webp`
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true })
const wholePriceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const fractionalPriceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatEventDate(dateTime: string): string {
  const date = new Date(dateTime)
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)} UTC`
}

export function formatPrice(amount: number): string {
  return (Number.isInteger(amount) ? wholePriceFormatter : fractionalPriceFormatter).format(amount)
}

export function getAvailability(event: Event, now = new Date()): { status: string, bookable: boolean } {
  if (event.availableSeats <= 0) return { status: 'Sold out', bookable: false }
  if (new Date(event.dateTime).getTime() <= now.getTime()) return { status: 'Event started', bookable: false }
  return { status: 'Available', bookable: true }
}
