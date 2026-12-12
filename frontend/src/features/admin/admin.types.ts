import type { Event } from '../events/event.types'

export type AdminEventState =
  | { status: 'not-connected' }
  | { status: 'loading' }
  | { status: 'error', message: string, onRetry?: () => void }
  | { status: 'ready', events: readonly Event[], complete: boolean }

export type EventInput = Omit<Event, 'id'>
export type EventDetailsInput = Omit<EventInput, 'availableSeats'>
export type EventMutationResult = { ok: true, event: Event } | { ok: false, reason: string, message: string, fieldErrors?: Partial<Record<keyof EventInput, string>> }
export type DeleteEventResult = { ok: true, eventId: string } | { ok: false, reason: string, message: string }
export type CreateEvent = (input: EventInput) => Promise<EventMutationResult>
export type UpdateEvent = (id: string, input: EventDetailsInput) => Promise<EventMutationResult>
export type DeleteEvent = (id: string) => Promise<DeleteEventResult>
export type AddSeats = (id: string, input: { seats: number }) => Promise<EventMutationResult>
