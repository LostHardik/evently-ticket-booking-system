import type { Event } from '../events/event.types'

export type AdminEventState =
  | { status: 'not-connected' }
  | { status: 'loading' }
  | { status: 'error', message: string, onRetry?: () => void }
  | { status: 'ready', events: readonly Event[], complete: boolean }
