import { Route, Routes } from 'react-router-dom'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import HomePage from './features/home/HomePage'
import EventDetailsPage from './features/events/EventDetailsPage'
import type { EventState } from './features/events/EventDiscovery'

export default function App({ eventState }: { eventState?: EventState }) {
  return <Routes>
    <Route path="/" element={<HomePage eventState={eventState} />} />
    <Route path="/events/:eventId" element={<EventDetailsPage eventState={eventState ?? { status: 'not-connected' }} />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
  </Routes>
}
