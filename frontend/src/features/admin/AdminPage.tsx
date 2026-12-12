import AdminLayout from './AdminLayout'
import AdminEventTable from './AdminEventTable'
import type { AdminEventState } from './admin.types'

interface AdminPageProps {
  title: 'Dashboard' | 'Manage Events'
  adminDisplayName?: string
  eventState: AdminEventState
  now?: Date
  preview?: boolean
}

export default function AdminPage({ title, adminDisplayName, eventState, now = new Date(), preview = false }: AdminPageProps) {
  const events = eventState.status === 'ready' ? eventState.events : []
  const complete = eventState.status === 'ready' && eventState.complete
  const upcoming = complete ? events.filter(event => new Date(event.dateTime).getTime() > now.getTime()) : []
  const counts = complete ? [events.length, upcoming.length, upcoming.filter(event => event.availableSeats <= 0).length] : null

  return <AdminLayout title={title} adminDisplayName={adminDisplayName} preview={preview}>
    <h1>{title}</h1>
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
    {eventState.status === 'ready' && events.length > 0 && <section aria-label="Event management list"><h2>Events</h2><AdminEventTable events={events} now={now} /></section>}
  </AdminLayout>
}
