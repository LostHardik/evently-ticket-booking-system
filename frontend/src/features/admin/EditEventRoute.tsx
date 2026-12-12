import { Link, useParams } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import EventFormPage from './EventFormPage'
import type { AdminEventState, UpdateEvent } from './admin.types'
import type { Event } from '../events/event.types'

interface EditEventRouteProps {
  eventState: AdminEventState
  onUpdateEvent?: UpdateEvent
  onSaved: (event: Event) => void
}

export default function EditEventRoute({ eventState, onUpdateEvent, onSaved }: EditEventRouteProps) {
  const { eventId } = useParams()
  if (eventState.status !== 'ready') return <AdminLayout title="Edit event"><h1>Edit event</h1><div className="admin-data-message">{eventState.status === 'loading' ? <p role="status">Loading event…</p> : eventState.status === 'error' ? <p role="alert">{eventState.message}</p> : <p>Administrator event service is not connected yet.</p>}</div></AdminLayout>
  const event = eventState.events.find(item => item.id === eventId)
  if (!event) return <AdminLayout title="Edit event"><h1>Edit event</h1><div className="admin-data-message"><p>Event not found.</p><Link to="/admin/events">Back to events</Link></div></AdminLayout>
  return <EventFormPage key={event.id} existingEvent={event} onUpdateEvent={onUpdateEvent} onSaved={onSaved} />
}
