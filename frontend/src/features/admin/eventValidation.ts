import type { EventDetailsInput, EventInput } from './admin.types'

export interface EventFormValues {
  name: string
  eventCode: string
  category: string
  venue: string
  date: string
  time: string
  ticketPrice: string
  availableSeats: string
}

export type EventFormErrors = Partial<Record<keyof EventFormValues, string>>

function validUtcDateTime(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null
  const result = new Date(`${date}T${time}:00.000Z`)
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 16) !== `${date}T${time}`) return null
  return result.toISOString()
}

export function validateEvent(values: EventFormValues, includeSeats: boolean): { errors: EventFormErrors, input?: EventInput | EventDetailsInput } {
  const errors: EventFormErrors = {}
  for (const field of ['name', 'eventCode', 'category', 'venue'] as const) {
    if (!values[field].trim()) errors[field] = 'Required'
  }
  if (!values.date) errors.date = 'Required'
  if (!values.time) errors.time = 'Required'
  const dateTime = validUtcDateTime(values.date, values.time)
  if (values.date && values.time && !dateTime) errors.date = 'Enter a valid date and time.'
  if (!values.ticketPrice.trim()) errors.ticketPrice = 'Required'
  else if (!/^(?:0|\d+)(?:\.\d{1,2})?$/.test(values.ticketPrice.trim()) || !Number.isFinite(Number(values.ticketPrice)) || !Number.isSafeInteger(Math.round(Number(values.ticketPrice) * 100))) errors.ticketPrice = 'Price must be a non-negative amount with up to two decimal places.'
  if (includeSeats) {
    if (!values.availableSeats.trim()) errors.availableSeats = 'Required'
    else if (!/^\d+$/.test(values.availableSeats.trim()) || !Number.isSafeInteger(Number(values.availableSeats))) errors.availableSeats = 'Seats must be a non-negative whole number.'
  }
  if (Object.keys(errors).length || !dateTime) return { errors }
  const details: EventDetailsInput = {
    name: values.name.trim(), eventCode: values.eventCode.trim(), category: values.category.trim(), venue: values.venue.trim(),
    dateTime, ticketPrice: Math.round(Number(values.ticketPrice) * 100) / 100,
  }
  return { errors, input: includeSeats ? { ...details, availableSeats: Number(values.availableSeats) } : details }
}
