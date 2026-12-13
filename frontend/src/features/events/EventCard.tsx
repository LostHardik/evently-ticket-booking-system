import { useEventClock } from './useEventClock'
import { Link } from 'react-router-dom'
import { eventCover, formatEventDate, formatPrice, getAvailability } from './eventPresentation'
import type { Event } from './event.types'

interface EventCardProps {
  event: Event
  now?: Date
  onBook?: (event: Event) => void
}

export default function EventCard({ event, now, onBook }: EventCardProps) {
  const availability = getAvailability(event, useEventClock([event.dateTime], now))

  return <article className="event-card" aria-label={event.name}>
    <div className="event-cover">
      <img src={eventCover(event.category)} alt="" width="800" height="450" loading="lazy" />
      <span className="event-category">{event.category}</span>
    </div>
    <h3>{event.name}</h3>
    <dl className="event-details">
      <div><dt className="sr-only">Date and time</dt><dd>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/></svg>
        {formatEventDate(event.dateTime)}
      </dd></div>
      <div><dt className="sr-only">Venue</dt><dd>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>
        {event.venue}
      </dd></div>
    </dl>
    <div className="event-card-price">
      <strong>{formatPrice(event.ticketPrice)}</strong>
      <span className={availability.bookable && event.availableSeats <= 5 ? 'low-seats' : undefined}>
        {availability.bookable ? `${event.availableSeats} ${event.availableSeats === 1 ? 'seat' : 'seats'} available` : availability.status}
      </span>
    </div>
    <div className="event-card-actions">
      <Link className="event-details-link" to={`/events/${encodeURIComponent(event.id)}`} aria-label={`View details for ${event.name}`}>View details</Link>
      <button type="button" disabled={!availability.bookable || !onBook} onClick={() => onBook?.(event)}>Book tickets</button>
    </div>
    {!onBook && availability.bookable && <p className="booking-unavailable">Booking is not available yet.</p>}
  </article>
}
