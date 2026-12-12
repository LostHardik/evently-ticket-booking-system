import { Route, Routes } from 'react-router-dom'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import HomePage from './features/home/HomePage'
import EventDetailsPage from './features/events/EventDetailsPage'
import MyBookingsPage from './features/bookings/MyBookingsPage'
import type { EventState } from './features/events/EventDiscovery'
import type { AuthStatus, BookingHistoryState, SubmitBooking } from './features/bookings/booking.types'

interface AppProps {
  eventState?: EventState
  authStatus?: AuthStatus
  onBook?: SubmitBooking
  bookingState?: BookingHistoryState
}

export default function App({ eventState, authStatus, onBook, bookingState }: AppProps) {
  return <Routes>
    <Route path="/" element={<HomePage eventState={eventState} />} />
    <Route path="/events/:eventId" element={<EventDetailsPage eventState={eventState ?? { status: 'not-connected' }} authStatus={authStatus} onBook={onBook} />} />
    <Route path="/my-bookings" element={<MyBookingsPage authStatus={authStatus} bookingState={bookingState ?? { status: 'not-connected' }} />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
  </Routes>
}
