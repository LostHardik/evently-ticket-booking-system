import AdminLayout from './AdminLayout'
import AdminEventTable from './AdminEventTable'
import type { AdminEventState } from './admin.types'
import { Link } from 'react-router-dom'
import { useRef, useState } from 'react'
import type { Event } from '../events/event.types'
import type { AddSeats, DeleteEvent } from './admin.types'
import DeleteEventDialog from './DeleteEventDialog'
import AddSeatsDialog from './AddSeatsDialog'

interface AdminPageProps {
  title: 'Dashboard' | 'Manage Events'
  adminDisplayName?: string
  eventState: AdminEventState
  now?: Date
  preview?: boolean
  feedback?: string
  onDeleteEvent?: DeleteEvent
  onDeleted?: (eventId: string) => void
  onAddSeats?: AddSeats
  onSeatsAdded?: (event: Event) => void
}

export default function AdminPage({ title, adminDisplayName, eventState, now = new Date(), preview = false, feedback, onDeleteEvent, onDeleted, onAddSeats, onSeatsAdded }: AdminPageProps) {
  const [deleteTarget, setDeleteTarget] = useState<Event | null>(null)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const deleteTrigger = useRef<HTMLButtonElement | null>(null)
  const createLink = useRef<HTMLAnchorElement | null>(null)
  const [seatTarget, setSeatTarget] = useState<Event | null>(null)
  const seatTrigger = useRef<HTMLButtonElement | null>(null)
  function closeSeats() { setSeatTarget(null); seatTrigger.current?.focus() }
  function closeDelete(restoreFocus = true) {
    setDeleteTarget(null)
    setDeleteError('')
    if (restoreFocus) deleteTrigger.current?.focus()
  }
  async function confirmDelete() {
    if (!deleteTarget || !onDeleteEvent || deletePending) return
    setDeletePending(true)
    setDeleteError('')
    try {
      const response = await onDeleteEvent(deleteTarget.id)
      if (response.ok && response.eventId === deleteTarget.id) { onDeleted?.(response.eventId); closeDelete(false); createLink.current?.focus() }
      else if (!response.ok) setDeleteError(response.message)
      else setDeleteError('Deletion response did not match this event.')
    } catch { setDeleteError('Event deletion failed. Please try again.') }
    finally { setDeletePending(false) }
  }
  const events = eventState.status === 'ready' ? eventState.events : []
  const complete = eventState.status === 'ready' && eventState.complete
  const upcoming = complete ? events.filter(event => new Date(event.dateTime).getTime() > now.getTime()) : []
  const counts = complete ? [events.length, upcoming.length, upcoming.filter(event => event.availableSeats <= 0).length] : null

  return <AdminLayout title={title} adminDisplayName={adminDisplayName} preview={preview}>
    <div className="admin-page-heading"><h1>{title}</h1>{!preview && <Link ref={createLink} className="admin-primary-link" to="/admin/events/new">Create event</Link>}</div>
    {feedback && <p role="status" className="admin-success">{feedback}</p>}
    {title === 'Dashboard' && <>
      <div className="admin-summary">
        {(['Total events', 'Upcoming events', 'Sold-out upcoming events'] as const).map((label, index) => <div className="admin-summary-card" key={label}><span>{label}</span><strong>{counts ? counts[index] : '—'}</strong></div>)}
      </div>
      {!complete && eventState.status === 'ready' && <p className="admin-summary-note">Summary unavailable for a partial collection.</p>}
    </>}
    {eventState.status === 'not-connected' && <div className="admin-data-message"><p>Administrator event service is not connected yet.</p></div>}
    {eventState.status === 'loading' && <div className="admin-data-message" role="status">Loading events…</div>}
    {eventState.status === 'error' && <div className="admin-data-message"><p role="alert">{eventState.message}</p>{eventState.onRetry && <button type="button" onClick={eventState.onRetry}>Retry</button>}</div>}
    {eventState.status === 'ready' && events.length === 0 && <div className="admin-data-message"><p>No events have been created yet.</p></div>}
    {eventState.status === 'ready' && events.length > 0 && <section aria-label="Event management list"><h2>Events</h2><AdminEventTable events={events} now={now} management={!preview} onDelete={(event, trigger) => { deleteTrigger.current = trigger; setDeleteTarget(event) }} onAddSeats={(event, trigger) => { seatTrigger.current = trigger; setSeatTarget(event) }} /></section>}
    {deleteTarget && !preview && <DeleteEventDialog event={deleteTarget} pending={deletePending} error={deleteError} serviceAvailable={Boolean(onDeleteEvent)} onClose={() => closeDelete()} onConfirm={confirmDelete} />}
    {seatTarget && !preview && <AddSeatsDialog event={seatTarget} onAddSeats={onAddSeats} onAdded={event => onSeatsAdded?.(event)} onClose={closeSeats} />}
  </AdminLayout>
}
