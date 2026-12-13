import { useEventClock } from './useEventClock'
import { Link } from 'react-router-dom'
import { formatEventDate, formatPrice, getAvailability } from './eventPresentation'
import type { Event } from './event.types'

interface EventCardProps {
  event: Event
  now?: Date
  onBook?: (event: Event) => void
}

export default function EventCard({ event, now, onBook }: EventCardProps) {
  const availability = getAvailability(event, useEventClock([event.dateTime], now))

  return <article className="event-card" aria-label={event.name}>
    <div className="event-card-top">
      <span className="event-category">{event.category}</span>
      <span className="event-status">{availability.status}</span>
    </div>
    <h3>{event.name}</h3>
    <Link className="event-details-link" to={`/events/${encodeURIComponent(event.id)}`} aria-label={`View details for ${event.name}`}>View details</Link>
    <dl className="event-details">
      <div><dt>Venue</dt><dd>{event.venue}</dd></div>
      <div><dt>Date and time</dt><dd>{formatEventDate(event.dateTime)}</dd></div>
      <div><dt>Ticket price</dt><dd>{formatPrice(event.ticketPrice)}</dd></div>
      <div><dt>Seats</dt><dd>{event.availableSeats} seats available</dd></div>
    </dl>
    <button type="button" disabled={!availability.bookable || !onBook} onClick={() => onBook?.(event)}>Book tickets</button>
    {!onBook && availability.bookable && <p className="booking-unavailable">Booking is not available yet.</p>}
  </article>
}
