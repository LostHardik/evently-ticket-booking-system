import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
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
import type { AuthStatus, BookingHistoryState, CancelBooking, SubmitBooking } from './features/bookings/booking.types'
import type { UserRole } from './features/auth/auth.types'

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

export default function App({ eventState, authStatus, onBook, bookingState, onCancel, now, getNow, userRole, adminDisplayName, adminEventState, onCreateEvent, onUpdateEvent, onDeleteEvent, onAddSeats }: AppProps) {
  const [localAdminEvents, setLocalAdminEvents] = useState<{ source?: AdminEventState, events: Event[] } | null>(null)
  const [adminFeedback, setAdminFeedback] = useState('')
  const currentAdminState: AdminEventState = adminEventState?.status === 'ready' && localAdminEvents?.source === adminEventState
    ? { ...adminEventState, events: localAdminEvents.events } : adminEventState ?? { status: 'not-connected' }
  function created(event: Event) {
    if (currentAdminState.status === 'ready') setLocalAdminEvents({ source: adminEventState, events: [...currentAdminState.events, event] })
    setAdminFeedback('Event created successfully.')
  }
  function updated(event: Event) {
    if (currentAdminState.status === 'ready') setLocalAdminEvents({ source: adminEventState, events: currentAdminState.events.map(item => item.id === event.id ? event : item) })
    setAdminFeedback('Event updated successfully.')
  }
  function deleted(eventId: string) {
    if (currentAdminState.status === 'ready') setLocalAdminEvents({ source: adminEventState, events: currentAdminState.events.filter(item => item.id !== eventId) })
    setAdminFeedback('Event deleted successfully.')
  }
  function seatsAdded(event: Event) {
    if (currentAdminState.status === 'ready') setLocalAdminEvents({ source: adminEventState, events: currentAdminState.events.map(item => item.id === event.id ? event : item) })
    setAdminFeedback('Seats added successfully.')
  }
  return <Routes>
    <Route path="/" element={<HomePage eventState={eventState} />} />
    <Route path="/events/:eventId" element={<EventDetailsPage eventState={eventState ?? { status: 'not-connected' }} authStatus={authStatus} onBook={onBook} />} />
    <Route path="/my-bookings" element={<MyBookingsPage authStatus={authStatus} bookingState={bookingState ?? { status: 'not-connected' }} onCancel={onCancel} now={now} getNow={getNow} />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/admin-preview" element={<AdminPage title="Dashboard" eventState={{ status: 'not-connected' }} preview />} />
    <Route path="/admin-preview/events" element={<AdminPage title="Manage Events" eventState={{ status: 'not-connected' }} preview />} />
    <Route path="/admin" element={<AdminAccess authStatus={authStatus} userRole={userRole}><AdminPage title="Dashboard" adminDisplayName={adminDisplayName} eventState={currentAdminState} now={now} feedback={adminFeedback} onDeleteEvent={onDeleteEvent} onDeleted={deleted} onAddSeats={onAddSeats} onSeatsAdded={seatsAdded} /></AdminAccess>} />
    <Route path="/admin/events" element={<AdminAccess authStatus={authStatus} userRole={userRole}><AdminPage title="Manage Events" adminDisplayName={adminDisplayName} eventState={currentAdminState} now={now} feedback={adminFeedback} onDeleteEvent={onDeleteEvent} onDeleted={deleted} onAddSeats={onAddSeats} onSeatsAdded={seatsAdded} /></AdminAccess>} />
    <Route path="/admin/events/new" element={<AdminAccess authStatus={authStatus} userRole={userRole}><EventFormPage onCreateEvent={onCreateEvent} onSaved={created} /></AdminAccess>} />
    <Route path="/admin/events/:eventId/edit" element={<AdminAccess authStatus={authStatus} userRole={userRole}><EditEventRoute eventState={currentAdminState} onUpdateEvent={onUpdateEvent} onSaved={updated} /></AdminAccess>} />
  </Routes>
}
