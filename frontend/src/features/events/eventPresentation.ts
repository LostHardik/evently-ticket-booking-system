import type { Event } from './event.types'

const dateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true })
const priceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })

export function formatEventDate(dateTime: string): string {
  const date = new Date(dateTime)
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)} UTC`
}

export function formatPrice(amount: number): string {
  return priceFormatter.format(amount)
}

export function getAvailability(event: Event, now = new Date()): { status: string, bookable: boolean } {
  if (event.availableSeats <= 0) return { status: 'Sold out', bookable: false }
  if (new Date(event.dateTime).getTime() <= now.getTime()) return { status: 'Event started', bookable: false }
  return { status: 'Available', bookable: true }
}
