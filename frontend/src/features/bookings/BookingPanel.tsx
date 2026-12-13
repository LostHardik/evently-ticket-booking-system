import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice, getAvailability } from '../events/eventPresentation'
import type { Event } from '../events/event.types'
import type { AuthStatus, BookingConfirmation, BookingFailureReason, SubmitBooking } from './booking.types'

interface BookingPanelProps {
  event: Event
  now?: Date
  getNow?: () => Date
  authStatus?: AuthStatus
  onSubmit?: SubmitBooking
}

const failureMessages: Record<BookingFailureReason, string> = {
  AUTH_REQUIRED: 'Sign in is required to book tickets.',
  INSUFFICIENT_SEATS: 'Not enough seats are available for this booking.',
  SOLD_OUT: 'This event is sold out.',
  EVENT_STARTED: 'This event has started.',
  EVENT_NOT_FOUND: 'This event is no longer available.',
  REQUEST_FAILED: 'Booking request failed. Please try again.',
}

export default function BookingPanel(props: BookingPanelProps) {
  return <BookingPanelContent key={props.event.id} {...props} />
}

function BookingPanelContent({ event, now = new Date(), getNow, authStatus = 'unavailable', onSubmit }: BookingPanelProps) {
  const [quantity, setQuantity] = useState(event.availableSeats > 0 ? '1' : '0')
  const [serverSeats, setServerSeats] = useState<{ eventSeats: number, value: number } | undefined>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [blockedReason, setBlockedReason] = useState<BookingFailureReason | null>(null)
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null)
  const availableSeats = serverSeats?.eventSeats === event.availableSeats ? serverSeats.value : event.availableSeats
  const currentEvent = { ...event, availableSeats }
  const loginDestination = `/login?returnTo=${encodeURIComponent(`/events/${encodeURIComponent(event.id)}`)}`
  const selected = Number(quantity)
  const validQuantity = quantity.trim() !== '' && Number.isInteger(selected) && selected >= 1 && selected <= availableSeats
  const availability = getAvailability(currentEvent, now)
  const quantityError = selected > availableSeats && availableSeats > 0
    ? `Only ${availableSeats} ${availableSeats === 1 ? 'seat is' : 'seats are'} available for your selected quantity.`
    : !validQuantity && availableSeats > 0 ? `Enter a whole number between 1 and ${availableSeats}.` : ''
  const totalPaise = validQuantity ? Math.round(event.ticketPrice * 100) * selected : 0

  async function confirmBooking() {
    if (pending || !onSubmit || authStatus !== 'authenticated' || blockedReason || !validQuantity) return
    const submitTime = getNow?.() ?? new Date()
    if (!getAvailability(currentEvent, submitTime).bookable) {
      setError(new Date(event.dateTime).getTime() <= submitTime.getTime() ? failureMessages.EVENT_STARTED : failureMessages.SOLD_OUT)
      return
    }
    setPending(true)
    setError('')
    try {
      const response = await onSubmit({ eventId: event.id, tickets: selected })
      if (response.ok) {
        setConfirmation(response.booking)
      } else {
        if (response.availableSeats !== undefined) setServerSeats({ eventSeats: event.availableSeats, value: response.availableSeats })
        if (response.reason === 'SOLD_OUT') setServerSeats({ eventSeats: event.availableSeats, value: 0 })
        if (response.reason === 'AUTH_REQUIRED' || response.reason === 'EVENT_STARTED' || response.reason === 'EVENT_NOT_FOUND') setBlockedReason(response.reason)
        setError(response.reason === 'INSUFFICIENT_SEATS' && response.availableSeats !== undefined && response.availableSeats > 0
          ? '' : failureMessages[response.reason])
      }
    } catch {
      setError(failureMessages.REQUEST_FAILED)
    } finally {
      setPending(false)
    }
  }

  if (confirmation) return <section className="booking-panel booking-confirmation" aria-labelledby="booking-confirmed-heading">
    <h2 id="booking-confirmed-heading">Booking confirmed</h2>
    <dl className="event-details">
      <div><dt>Booking reference</dt><dd>{confirmation.id}</dd></div>
      <div><dt>Event</dt><dd>{confirmation.eventName}</dd></div>
      <div><dt>Tickets</dt><dd>{confirmation.tickets} tickets</dd></div>
      <div><dt>Confirmed total</dt><dd>{formatPrice(confirmation.totalPrice)}</dd></div>
      <div><dt>Status</dt><dd>{confirmation.status}</dd></div>
    </dl>
    <Link className="back-to-events" to="/">Back to events</Link>
    <Link className="back-to-events" to="/my-bookings">View My Bookings</Link>
  </section>

  return <section className="booking-panel" aria-labelledby="booking-heading">
    <h2 id="booking-heading">Book tickets</h2>
    <p className="booking-event-name">{event.name}</p>
    <p className="booking-availability"><span>{blockedReason === 'EVENT_STARTED' ? 'Event started' : availability.status}</span> · {availableSeats} seats available</p>
    <div className="booking-line"><span>Price per ticket</span><strong>{formatPrice(event.ticketPrice)}</strong></div>
    <div className="quantity-field">
      <label htmlFor="ticket-quantity">Ticket quantity</label>
      <div className="quantity-controls">
        <button type="button" aria-label="Decrease tickets" disabled={!validQuantity || selected <= 1 || pending} onClick={() => setQuantity(String(selected - 1))}>−</button>
        <input id="ticket-quantity" type="number" min="1" max={availableSeats} step="1" value={quantity} disabled={pending}
          aria-invalid={Boolean(quantityError)} aria-describedby={quantityError ? 'quantity-error' : undefined}
          onChange={(change) => { setQuantity(change.target.value); setError('') }} />
        <button type="button" aria-label="Increase tickets" disabled={!validQuantity || selected >= availableSeats || pending} onClick={() => setQuantity(String(selected + 1))}>+</button>
      </div>
      {quantityError && <p id="quantity-error" className="quantity-error" role="alert">{quantityError}</p>}
    </div>
    <div className="booking-line booking-total"><span>Estimated total</span><strong>{validQuantity ? formatPrice(totalPaise / 100) : '—'}</strong></div>
    <button className="confirm-booking" type="button" disabled={!availability.bookable || !validQuantity || authStatus !== 'authenticated' || !onSubmit || pending || !!blockedReason} onClick={confirmBooking}>Confirm booking</button>
    {pending && <p className="booking-service-note" role="status">Booking in progress…</p>}
    {error && <p className="quantity-error" role="alert">{error}{error === failureMessages.REQUEST_FAILED && <> Check <Link to="/my-bookings">My Bookings</Link> before trying again.</>}</p>}
    {(authStatus === 'signed-out' || blockedReason === 'AUTH_REQUIRED') && <p className="booking-service-note"><Link to={loginDestination}>Sign in to book</Link></p>}
    {authStatus === 'unavailable' && <p className="booking-service-note">Authentication is not connected yet.</p>}
    {!onSubmit && <p className="booking-service-note">Booking service is not connected yet.</p>}
  </section>
}
