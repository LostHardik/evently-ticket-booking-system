import { useEffect, useState } from 'react'
import { Route, Routes, useParams } from 'react-router-dom'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import HomePage from './features/home/HomePage'
import EventDetailsPage from './features/events/EventDetailsPage'
import MyBookingsPage from './features/bookings/MyBookingsPage'
import AdminAccess from './features/admin/AdminAccess'
import AdminPage from './features/admin/AdminPage'
import EventFormPage from './features/admin/EventFormPage'
import EditEventRoute from './features/admin/EditEventRoute'
import type { AddSeats, AdminEventState, CreateEvent, DeleteEvent, UpdateEvent } from './features/admin/admin.types'
import type { Event } from './features/events/event.types'
import type { EventState } from './features/events/EventDiscovery'
import type { AuthStatus, BookingHistoryState, BookingRecord, BookingConfirmation, BookingFailureReason, CancellationFailureReason, CancelBooking, SubmitBooking } from './features/bookings/booking.types'
import type { UserRole } from './features/auth/auth.types'
import { AuthProvider, useOptionalAuth } from './features/auth/AuthContext'
import { ApiError } from './api'

interface AppProps {
  eventState?: EventState
  authStatus?: AuthStatus
  onBook?: SubmitBooking
  bookingState?: BookingHistoryState
  onCancel?: CancelBooking
  now?: Date
  getNow?: () => Date
  userRole?: UserRole
  adminDisplayName?: string
  adminEventState?: AdminEventState
  onCreateEvent?: CreateEvent
  onUpdateEvent?: UpdateEvent
  onDeleteEvent?: DeleteEvent
  onAddSeats?: AddSeats
}

export default function App(props: AppProps) {
  const auth = useOptionalAuth()
  return auth ? <AppRoutes {...props} /> : <AuthProvider><AppRoutes {...props} /></AuthProvider>
}

function AppRoutes({ eventState, authStatus, onBook, bookingState, onCancel, now, getNow, userRole, adminDisplayName, adminEventState, onCreateEvent, onUpdateEvent, onDeleteEvent, onAddSeats }: AppProps) {
  const auth = useOptionalAuth()!
  const currentAuthStatus = authStatus ?? (auth.session ? 'authenticated' : 'signed-out')
  const currentRole = userRole ?? (auth.session?.user.role === 'ADMIN' ? 'admin' : 'customer')
  const [localAdminEvents, setLocalAdminEvents] = useState<{ source?: AdminEventState, events: Event[] } | null>(null)
  const [adminFeedback, setAdminFeedback] = useState('')
  const currentAdminState: AdminEventState = adminEventState?.status === 'ready' && localAdminEvents?.source === adminEventState
    ? { ...adminEventState, events: localAdminEvents.events } : adminEventState ?? { status: 'not-connected' }
  function updateAdminEvents(change: (events: readonly Event[]) => Event[], message: string) {
    if (currentAdminState.status === 'ready') {
      setLocalAdminEvents({ source: adminEventState, events: change(currentAdminState.events) })
    }
    setAdminFeedback(message)
  }
  function created(event: Event) {
    updateAdminEvents(events => [...events, event], 'Event created successfully.')
  }
  function updated(event: Event) {
    updateAdminEvents(events => events.map(item => item.id === event.id ? event : item), 'Event updated successfully.')
  }
  function deleted(eventId: string) {
    updateAdminEvents(events => events.filter(item => item.id !== eventId), 'Event deleted successfully.')
  }
  function seatsAdded(event: Event) {
    updateAdminEvents(events => events.map(item => item.id === event.id ? event : item), 'Seats added successfully.')
  }
  return <Routes>
    <Route path="/" element={<HomePage eventState={eventState} />} />
    <Route path="/events/:eventId" element={eventState ? <EventDetailsPage eventState={eventState} authStatus={currentAuthStatus} onBook={onBook} /> : <LiveEventDetails authStatus={currentAuthStatus} onBook={onBook} />} />
    <Route path="/my-bookings" element={bookingState ? <MyBookingsPage authStatus={currentAuthStatus} bookingState={bookingState} onCancel={onCancel} now={now} getNow={getNow} /> : <LiveBookings authStatus={currentAuthStatus} now={now} getNow={getNow} />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/admin" element={<AdminAccess authStatus={currentAuthStatus} userRole={currentRole}><AdminPage title="Dashboard" adminDisplayName={adminDisplayName} eventState={currentAdminState} now={now} feedback={adminFeedback} onDeleteEvent={onDeleteEvent} onDeleted={deleted} onAddSeats={onAddSeats} onSeatsAdded={seatsAdded} /></AdminAccess>} />
    <Route path="/admin/events" element={<AdminAccess authStatus={currentAuthStatus} userRole={currentRole}><AdminPage title="Manage Events" adminDisplayName={adminDisplayName} eventState={currentAdminState} now={now} feedback={adminFeedback} onDeleteEvent={onDeleteEvent} onDeleted={deleted} onAddSeats={onAddSeats} onSeatsAdded={seatsAdded} /></AdminAccess>} />
    <Route path="/admin/events/new" element={<AdminAccess authStatus={currentAuthStatus} userRole={currentRole}><EventFormPage onCreateEvent={onCreateEvent} onSaved={created} /></AdminAccess>} />
    <Route path="/admin/events/:eventId/edit" element={<AdminAccess authStatus={currentAuthStatus} userRole={currentRole}><EditEventRoute eventState={currentAdminState} onUpdateEvent={onUpdateEvent} onSaved={updated} /></AdminAccess>} />
  </Routes>
}

function LiveBookings({ authStatus, now, getNow }: { authStatus: AuthStatus, now?: Date, getNow?: () => Date }) {
  const auth = useOptionalAuth()!
  const [state, setState] = useState<BookingHistoryState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const request = auth.request
  useEffect(() => {
    if (!auth.session) return
    const controller = new AbortController()
    setState({ status: 'loading' })
    request<{ bookings: BookingRecord[] }>('/api/bookings/me', { signal: controller.signal })
      .then(result => setState({ status: 'available', bookings: result.bookings }))
      .catch(error => { if (error?.name !== 'AbortError') setState({ status: 'error', message: error instanceof ApiError ? error.message : 'Could not load bookings.', onRetry: () => setReload(value => value + 1) }) })
    return () => controller.abort()
  }, [auth.session?.token, request, reload])
  const cancel: CancelBooking = async ({ bookingId }) => {
    try {
      const result = await request<{ booking: BookingRecord }>(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST' })
      void request<{ bookings: BookingRecord[] }>('/api/bookings/me')
        .then(latest => setState({ status: 'available', bookings: latest.bookings })).catch(() => undefined)
      return { ok: true, booking: result.booking }
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      const known: CancellationFailureReason[] = ['BOOKING_NOT_FOUND', 'NOT_PERMITTED', 'ALREADY_CANCELLED', 'EVENT_STARTED']
      const reason: CancellationFailureReason = known.includes(code as CancellationFailureReason) ? code as CancellationFailureReason
        : error instanceof ApiError && error.status === 401 ? 'AUTH_REQUIRED' : 'REQUEST_FAILED'
      return { ok: false, reason }
    }
  }
  return <MyBookingsPage authStatus={authStatus} bookingState={state} onCancel={cancel} now={now} getNow={getNow} />
}

function LiveEventDetails({ authStatus, onBook }: { authStatus: AuthStatus, onBook?: SubmitBooking }) {
  const { eventId } = useParams()
  const auth = useOptionalAuth()!
  const [state, setState] = useState<EventState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const request = auth.request
  useEffect(() => {
    if (!eventId || !auth.session) return
    const controller = new AbortController()
    setState({ status: 'loading' })
    request<{ event: Event }>(`/api/events/${encodeURIComponent(eventId)}`, { signal: controller.signal })
      .then(result => setState({ status: 'ready', events: [result.event] }))
      .catch(error => { if (error?.name !== 'AbortError') setState({ status: 'error', message: error instanceof ApiError ? error.message : 'Could not load event.', onRetry: () => setReload(value => value + 1) }) })
    return () => controller.abort()
  }, [eventId, auth.session?.token, request, reload])
  const submit: SubmitBooking = onBook ?? (async ({ eventId: selectedId, tickets }) => {
    try {
      const result = await request<{ booking: BookingConfirmation }>(`/api/events/${encodeURIComponent(selectedId)}/book`, { method: 'POST', body: { tickets } })
      void request<{ event: Event }>(`/api/events/${encodeURIComponent(selectedId)}`)
        .then(latest => setState({ status: 'ready', events: [latest.event] })).catch(() => undefined)
      return { ok: true, booking: result.booking }
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      const reason: BookingFailureReason = code === 'INSUFFICIENT_SEATS' ? 'INSUFFICIENT_SEATS'
        : code === 'EVENT_STARTED' ? 'EVENT_STARTED' : code === 'EVENT_NOT_FOUND' ? 'EVENT_NOT_FOUND'
          : error instanceof ApiError && error.status === 401 ? 'AUTH_REQUIRED' : 'REQUEST_FAILED'
      if (reason === 'INSUFFICIENT_SEATS') {
        try {
          const latest = await request<{ event: Event }>(`/api/events/${encodeURIComponent(selectedId)}`)
          setState({ status: 'ready', events: [latest.event] })
          return { ok: false, reason, availableSeats: latest.event.availableSeats }
        } catch { /* Keep the booking error if availability cannot be refreshed. */ }
      }
      return { ok: false, reason }
    }
  })
  return <EventDetailsPage eventState={auth.session ? state : { status: 'error', message: 'Sign in to view event details.' }} authStatus={authStatus} onBook={submit} />
}
