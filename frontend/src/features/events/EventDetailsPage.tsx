import { useEventClock } from './useEventClock'
import { Link, useParams } from 'react-router-dom'
import CustomerLayout from '../home/CustomerLayout'
import BookingPanel from '../bookings/BookingPanel'
import type { EventState } from './EventDiscovery'
import type { AuthStatus, SubmitBooking } from '../bookings/booking.types'
import { eventCover, formatEventDate, formatPrice, getAvailability } from './eventPresentation'

interface EventDetailsPageProps {
  eventState: EventState
  authStatus?: AuthStatus
  onBook?: SubmitBooking
}

export default function EventDetailsPage({ eventState, authStatus, onBook }: EventDetailsPageProps) {
  const { eventId } = useParams()
  const event = eventState.status === 'ready' ? eventState.events.find((item) => item.id === eventId) : undefined

  const now = useEventClock(event ? [event.dateTime] : [])

  return <CustomerLayout>
    <section className="event-details-page customer-container" aria-label="Event details">
      <Link className="back-to-events" to="/">← Back to events</Link>
      {eventState.status === 'not-connected' && <div className="details-message"><h1>Event details unavailable</h1><p>Event details are unavailable until the event service is connected.</p></div>}
      {eventState.status === 'loading' && <p className="details-message" role="status">Loading event details…</p>}
      {eventState.status === 'error' && <div className="details-message" role="alert"><h1>Unable to load event</h1><p>{eventState.message}</p>{authStatus === 'signed-out' && <Link to={`/login?returnTo=${encodeURIComponent(`/events/${encodeURIComponent(eventId ?? '')}`)}`}>Sign in to continue</Link>}{eventState.onRetry && <button type="button" onClick={eventState.onRetry}>Retry</button>}</div>}
      {eventState.status === 'ready' && !event && <div className="details-message"><h1>Event not found</h1><p>This event is not in the available event collection.</p></div>}
      {event && <div className="event-details-layout">
        <div className="event-information">
          <div className="event-cover"><img src={eventCover(event.category)} alt="" width="800" height="450" /></div>
          <div className="event-information-top"><span className="event-category">{event.category}</span><span className="event-status">{getAvailability(event, now).status}</span></div>
          <h1>{event.name}</h1>
          <dl className="event-details">
            <div><dt>Event code</dt><dd>{event.eventCode}</dd></div>
            <div><dt>Venue</dt><dd>{event.venue}</dd></div>
            <div><dt>Date and time</dt><dd>{formatEventDate(event.dateTime)}</dd></div>
            <div><dt>Ticket price</dt><dd>{formatPrice(event.ticketPrice)}</dd></div>
            <div><dt>Seats</dt><dd>{event.availableSeats} seats available</dd></div>
          </dl>
        </div>
        <BookingPanel key={event.id} event={event} now={now} authStatus={authStatus} onSubmit={onBook} />
      </div>}
    </section>
  </CustomerLayout>
}
