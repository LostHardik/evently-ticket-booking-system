import { Link } from 'react-router-dom'
import CustomerLayout from '../home/CustomerLayout'
import { formatEventDate, formatPrice } from '../events/eventPresentation'
import type { AuthStatus, BookingHistoryState, BookingRecord } from './booking.types'

interface MyBookingsPageProps {
  authStatus?: AuthStatus
  bookingState: BookingHistoryState
}

function BookingCard({ booking }: { booking: BookingRecord }) {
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
  </article>
}

export default function MyBookingsPage({ authStatus = 'unavailable', bookingState }: MyBookingsPageProps) {
  let content
  if (authStatus === 'unavailable') content = <div className="history-message"><p>Authentication is not connected yet.</p></div>
  else if (authStatus === 'signed-out') content = <div className="history-message"><p>Sign in to view your bookings.</p><Link to="/login?returnTo=%2Fmy-bookings">Sign in</Link></div>
  else if (bookingState.status === 'not-connected') content = <div className="history-message"><p>Booking history is not available yet. The service is not connected.</p></div>
  else if (bookingState.status === 'loading') content = <div className="history-message" role="status">Loading your bookings…</div>
  else if (bookingState.status === 'error') content = <div className="history-message"><p role="alert">{bookingState.message}</p>{bookingState.onRetry && <button type="button" onClick={bookingState.onRetry}>Retry</button>}</div>
  else if (!bookingState.bookings.length) content = <div className="history-message"><p>You have no bookings yet.</p><Link to="/">Explore events</Link></div>
  else content = <div className="history-list">{[...bookingState.bookings].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(booking => <BookingCard key={booking.id} booking={booking} />)}</div>

  return <CustomerLayout><div className="customer-container history-page"><header className="history-heading"><p className="section-eyebrow">YOUR TICKETS</p><h1>My Bookings</h1><p>View your event tickets and booking history.</p></header>{content}</div></CustomerLayout>
}
