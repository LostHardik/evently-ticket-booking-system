import { useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../home/CustomerLayout'
import { formatEventDate, formatPrice } from '../events/eventPresentation'
import type { AuthStatus, BookingHistoryState, BookingRecord, CancelBooking } from './booking.types'
import { canCancelBooking, filterBookings, type BookingFilter } from './bookingRules'

interface MyBookingsPageProps {
  authStatus?: AuthStatus
  bookingState: BookingHistoryState
  onCancel?: CancelBooking
  now?: Date
  getNow?: () => Date
}

function BookingCard({ booking, canCancel, onSelect }: { booking: BookingRecord, canCancel: boolean, onSelect: () => void }) {
  return <article className="history-card">
    <div className="history-card-heading">
      <div>
        {booking.eventCategory && <span className="event-category">{booking.eventCategory}</span>}
        <h2>{booking.eventName}</h2>
      </div>
      <span className={`booking-status booking-status-${booking.status}`}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
    </div>
    <dl className="event-details history-details">
      <div><dt>Venue</dt><dd>{booking.eventVenue}</dd></div>
      <div><dt>Event date</dt><dd>{formatEventDate(booking.eventDateTime)}</dd></div>
      <div><dt>Booking reference</dt><dd>{booking.id}</dd></div>
      <div><dt>Tickets</dt><dd>{booking.tickets} tickets</dd></div>
      <div><dt>Confirmed total</dt><dd>{formatPrice(booking.totalPrice)}</dd></div>
      <div><dt>Booked on</dt><dd>{formatEventDate(booking.createdAt)}</dd></div>
    </dl>
    {canCancel && <button className="cancel-booking" type="button" onClick={onSelect}>Cancel booking</button>}
  </article>
}

export default function MyBookingsPage({ authStatus = 'unavailable', bookingState, onCancel, now = new Date() }: MyBookingsPageProps) {
  const [filter, setFilter] = useState<BookingFilter>('all')
  const [selected, setSelected] = useState<BookingRecord | null>(null)
  let content
  if (authStatus === 'unavailable') content = <div className="history-message"><p>Authentication is not connected yet.</p></div>
  else if (authStatus === 'signed-out') content = <div className="history-message"><p>Sign in to view your bookings.</p><Link to="/login?returnTo=%2Fmy-bookings">Sign in</Link></div>
  else if (bookingState.status === 'not-connected') content = <div className="history-message"><p>Booking history is not available yet. The service is not connected.</p></div>
  else if (bookingState.status === 'loading') content = <div className="history-message" role="status">Loading your bookings…</div>
  else if (bookingState.status === 'error') content = <div className="history-message"><p role="alert">{bookingState.message}</p>{bookingState.onRetry && <button type="button" onClick={bookingState.onRetry}>Retry</button>}</div>
  else if (!bookingState.bookings.length) content = <div className="history-message"><p>You have no bookings yet.</p><Link to="/">Explore events</Link></div>
  else {
    const matching = filterBookings(bookingState.bookings, filter, now)
    content = <>
      <div className="history-filters" role="group" aria-label="Booking filters">
        {([['all', 'All bookings'], ['upcoming', 'Upcoming'], ['past', 'Past events'], ['cancelled', 'Cancelled']] as const).map(([value, label]) =>
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {!onCancel && <p className="booking-service-note">Cancellation service is not connected yet.</p>}
      {matching.length ? <div className="history-list">{[...matching].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(booking => <BookingCard key={booking.id} booking={booking} canCancel={!!onCancel && canCancelBooking(booking, now)} onSelect={() => setSelected(booking)} />)}</div>
        : <div className="history-message"><p>No bookings match this filter.</p><button type="button" onClick={() => setFilter('all')}>Show all bookings</button></div>}
      {selected && <div className="cancel-dialog-backdrop"><div className="cancel-dialog" role="dialog" aria-modal="true" aria-label="Cancel booking?"><h2>Cancel booking?</h2><p>{selected.eventName} · {selected.id}</p><button type="button" onClick={() => setSelected(null)}>Keep booking</button></div></div>}
    </>
  }

  return <CustomerLayout><div className="customer-container history-page"><header className="history-heading"><p className="section-eyebrow">YOUR TICKETS</p><h1>My Bookings</h1><p>View your event tickets and booking history.</p></header>{content}</div></CustomerLayout>
}
