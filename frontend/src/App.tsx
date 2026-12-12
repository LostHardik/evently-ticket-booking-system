import { Route, Routes } from 'react-router-dom'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import HomePage from './features/home/HomePage'
import EventDetailsPage from './features/events/EventDetailsPage'
import MyBookingsPage from './features/bookings/MyBookingsPage'
import AdminAccess from './features/admin/AdminAccess'
import AdminPage from './features/admin/AdminPage'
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
}

export default function App({ eventState, authStatus, onBook, bookingState, onCancel, now, getNow, userRole, adminDisplayName }: AppProps) {
  return <Routes>
    <Route path="/" element={<HomePage eventState={eventState} />} />
    <Route path="/events/:eventId" element={<EventDetailsPage eventState={eventState ?? { status: 'not-connected' }} authStatus={authStatus} onBook={onBook} />} />
    <Route path="/my-bookings" element={<MyBookingsPage authStatus={authStatus} bookingState={bookingState ?? { status: 'not-connected' }} onCancel={onCancel} now={now} getNow={getNow} />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/admin" element={<AdminAccess authStatus={authStatus} userRole={userRole}><AdminPage title="Dashboard" adminDisplayName={adminDisplayName} /></AdminAccess>} />
    <Route path="/admin/events" element={<AdminAccess authStatus={authStatus} userRole={userRole}><AdminPage title="Manage Events" adminDisplayName={adminDisplayName} /></AdminAccess>} />
  </Routes>
}
