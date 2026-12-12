import { useEffect, useState } from 'react'
import { formatPrice, getAvailability } from '../events/eventPresentation'
import type { Event } from '../events/event.types'

interface BookingPanelProps {
  event: Event
  now?: Date
}

export default function BookingPanel({ event, now = new Date() }: BookingPanelProps) {
  const [quantity, setQuantity] = useState(event.availableSeats > 0 ? '1' : '0')
  const selected = Number(quantity)
  const validQuantity = quantity.trim() !== '' && Number.isInteger(selected) && selected >= 1 && selected <= event.availableSeats
  const availability = getAvailability(event, now)
  const quantityError = selected > event.availableSeats && event.availableSeats > 0
    ? `Only ${event.availableSeats} ${event.availableSeats === 1 ? 'seat is' : 'seats are'} available for your selected quantity.`
    : !validQuantity && event.availableSeats > 0 ? `Enter a whole number between 1 and ${event.availableSeats}.` : ''
  const totalPaise = validQuantity ? Math.round(event.ticketPrice * 100) * selected : 0

  useEffect(() => {
    setQuantity(event.availableSeats > 0 ? '1' : '0')
  }, [event.id])

  return <section className="booking-panel" aria-labelledby="booking-heading">
    <h2 id="booking-heading">Book tickets</h2>
    <p className="booking-event-name">{event.name}</p>
    <p className="booking-availability"><span>{availability.status}</span> · {event.availableSeats} seats available</p>
    <div className="booking-line"><span>Price per ticket</span><strong>{formatPrice(event.ticketPrice)}</strong></div>
    <div className="quantity-field">
      <label htmlFor="ticket-quantity">Ticket quantity</label>
      <div className="quantity-controls">
        <button type="button" aria-label="Decrease tickets" disabled={!validQuantity || selected <= 1} onClick={() => setQuantity(String(selected - 1))}>−</button>
        <input id="ticket-quantity" type="number" min="1" max={event.availableSeats} step="1" value={quantity} onChange={(change) => setQuantity(change.target.value)} />
        <button type="button" aria-label="Increase tickets" disabled={!validQuantity || selected >= event.availableSeats} onClick={() => setQuantity(String(selected + 1))}>+</button>
      </div>
      {quantityError && <p className="quantity-error" role="alert">{quantityError}</p>}
    </div>
    <div className="booking-line booking-total"><span>Estimated total</span><strong>{validQuantity ? formatPrice(totalPaise / 100) : '—'}</strong></div>
    <button className="confirm-booking" type="button" disabled>Confirm booking</button>
    <p className="booking-service-note">Booking service is not connected yet.</p>
  </section>
}
