import { useEventClock } from '../events/useEventClock'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../home/CustomerLayout'
import { formatEventDate, formatPrice } from '../events/eventPresentation'
import type { AuthStatus, BookingHistoryState, BookingRecord, CancelBooking } from './booking.types'
import { canCancelBooking, filterBookings, type BookingFilter } from './bookingRules'
import CancelBookingDialog from './CancelBookingDialog'

interface MyBookingsPageProps {
  authStatus?: AuthStatus
  bookingState: BookingHistoryState
  onCancel?: CancelBooking
  now?: Date
  getNow?: () => Date
}

const cancellationMessages = {
  AUTH_REQUIRED: 'Sign in is required to cancel this booking.',
  BOOKING_NOT_FOUND: 'This booking could not be found.',
  NOT_PERMITTED: 'Cancellation is not permitted for this booking.',
  ALREADY_CANCELLED: 'This booking is already cancelled.',
  EVENT_STARTED: 'This event has started. Cancellation is no longer available.',
  REQUEST_FAILED: 'Cancellation request failed. Please try again.',
} as const

function BookingCard({ booking, canCancel, onSelect }: { booking: BookingRecord, canCancel: boolean, onSelect: (trigger: HTMLButtonElement) => void }) {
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
    {canCancel && <button className="cancel-booking" type="button" onClick={event => onSelect(event.currentTarget)}>Cancel booking</button>}
  </article>
}

export default function MyBookingsPage({ authStatus = 'unavailable', bookingState, onCancel, now: fixedTime, getNow }: MyBookingsPageProps) {
  const [filter, setFilter] = useState<BookingFilter>('all')
  const [selected, setSelected] = useState<BookingRecord | null>(null)
  const [updated, setUpdated] = useState<Record<string, BookingRecord>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const pendingGuard = useRef(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const availableBookings = bookingState.status === 'available' ? bookingState.bookings.map(booking => updated[booking.id] ?? booking) : []

  const now = useEventClock(availableBookings.map(booking => booking.eventDateTime), fixedTime)

  function closeDialog() {
    if (pendingGuard.current) return
    triggerRef.current?.focus()
    setSelected(null)
    setError('')
  }

  async function confirmCancellation() {
    if (pendingGuard.current || !selected) return
    const current = availableBookings.find(booking => booking.id === selected.id)
    if (authStatus !== 'authenticated') { setError(cancellationMessages.AUTH_REQUIRED); return }
    if (!onCancel) { setError('Cancellation service is not connected yet.'); return }
    if (!current) { setError(cancellationMessages.BOOKING_NOT_FOUND); return }
    if (!canCancelBooking(current, getNow?.() ?? new Date())) {
      setError(current.status === 'cancelled' ? cancellationMessages.ALREADY_CANCELLED : cancellationMessages.EVENT_STARTED)
      return
    }
    pendingGuard.current = true
    setPending(true)
    setError('')
    try {
      const response = await onCancel({ bookingId: current.id })
      if (response.ok && response.booking.id === current.id && response.booking.status === 'cancelled') {
        setUpdated(previous => ({ ...previous, [current.id]: response.booking }))
        setSuccess('Booking cancelled successfully.')
        setSelected(null)
      } else if (response.ok) {
        setError(cancellationMessages.REQUEST_FAILED)
      } else {
        setError(response.message ?? cancellationMessages[response.reason])
      }
    } catch {
      setError(cancellationMessages.REQUEST_FAILED)
    } finally {
      pendingGuard.current = false
      setPending(false)
    }
  }
  let content
  if (authStatus === 'unavailable') content = <div className="history-message"><p>Authentication is not connected yet.</p></div>
  else if (authStatus === 'signed-out') content = <div className="history-message"><p>Sign in to view your bookings.</p><Link to="/login?returnTo=%2Fmy-bookings">Sign in</Link></div>
  else if (bookingState.status === 'not-connected') content = <div className="history-message"><p>Booking history is not available yet. The service is not connected.</p></div>
  else if (bookingState.status === 'loading') content = <div className="history-message" role="status">Loading your bookings…</div>
  else if (bookingState.status === 'error') content = <div className="history-message"><p role="alert">{bookingState.message}</p>{bookingState.onRetry && <button type="button" onClick={bookingState.onRetry}>Retry</button>}</div>
  else if (!availableBookings.length) content = <div className="history-message"><p>You have no bookings yet.</p><Link to="/">Explore events</Link></div>
  else {
    const matching = filterBookings(availableBookings, filter, now)
    content = <>
      {success && <p className="cancel-success" role="status">{success}</p>}
      <div className="history-filters" role="group" aria-label="Booking filters">
        {([['all', 'All bookings'], ['upcoming', 'Upcoming'], ['past', 'Past events'], ['cancelled', 'Cancelled']] as const).map(([value, label]) =>
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {!onCancel && <p className="booking-service-note">Cancellation service is not connected yet.</p>}
      {matching.length ? <div className="history-list">{[...matching].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(booking => <BookingCard key={booking.id} booking={booking} canCancel={!!onCancel && canCancelBooking(booking, now)} onSelect={trigger => { triggerRef.current = trigger; setSelected(booking); setError(''); setSuccess('') }} />)}</div>
        : <div className="history-message"><p>No bookings match this filter.</p><button type="button" onClick={() => setFilter('all')}>Show all bookings</button></div>}
      {selected && <CancelBookingDialog booking={selected} pending={pending} error={error} onClose={closeDialog} onConfirm={confirmCancellation} />}
    </>
  }

  return <CustomerLayout><div className="customer-container history-page"><header className="history-heading"><p className="section-eyebrow">YOUR TICKETS</p><h1>My Bookings</h1><p>View your event tickets and booking history.</p></header>{content}</div></CustomerLayout>
}
