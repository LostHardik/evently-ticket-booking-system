import type { Event } from './event.types'

interface EventCardProps {
  event: Event
  now?: Date
  onBook?: (event: Event) => void
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true })
const priceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })

export default function EventCard({ event, now = new Date(), onBook }: EventCardProps) {
  const startsAt = new Date(event.dateTime)
  const started = startsAt.getTime() <= now.getTime()
  const soldOut = event.availableSeats === 0
  const status = soldOut ? 'Sold out' : started ? 'Event started' : 'Available'

  return <article className="event-card" aria-label={event.name}>
    <div className="event-card-top">
      <span className="event-category">{event.category}</span>
      <span className="event-status">{status}</span>
    </div>
    <h3>{event.name}</h3>
    <dl className="event-details">
      <div><dt>Venue</dt><dd>{event.venue}</dd></div>
      <div><dt>Date and time</dt><dd>{dateFormatter.format(startsAt)} · {timeFormatter.format(startsAt)} UTC</dd></div>
      <div><dt>Ticket price</dt><dd>{priceFormatter.format(event.ticketPrice)}</dd></div>
      <div><dt>Seats</dt><dd>{event.availableSeats} seats available</dd></div>
    </dl>
    <button type="button" disabled={soldOut || started || !onBook} onClick={() => onBook?.(event)}>Book tickets</button>
    {!onBook && !soldOut && !started && <p className="booking-unavailable">Booking is not available yet.</p>}
  </article>
}
