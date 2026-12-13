import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import BookingPanel from './BookingPanel'

const booking = {
  id: 'booking-42', eventId: 'event-1', eventName: 'Evening Concert',
  eventCategory: 'Music', eventVenue: 'River Hall', eventDateTime: '2028-06-02T18:30:00Z',
  tickets: 2, unitPrice: 250, totalPrice: 500, createdAt: '2028-05-25T10:00:00Z',
  status: 'confirmed' as const,
}

function renderBookings(props: Record<string, unknown> = {}) {
  render(<MemoryRouter initialEntries={['/my-bookings']}><App {...props} /></MemoryRouter>)
}

describe('personal booking history', () => {
  it('removes cancellation when the event starts while viewing history', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2028-06-02T18:29:59Z'))
      renderBookings({ authStatus: 'authenticated', onCancel: vi.fn(), bookingState: { status: 'available', bookings: [booking] } })
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeEnabled()
      act(() => vi.advanceTimersByTime(1000))
      expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens My Bookings from customer navigation', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><App /></MemoryRouter>)
    await user.click(screen.getByRole('link', { name: /my bookings/i }))
    expect(screen.getByRole('heading', { name: 'My Bookings' })).toBeInTheDocument()
  })

  it('does not reveal supplied bookings to signed-out customers', () => {
    renderBookings({ authStatus: 'signed-out', bookingState: { status: 'available', bookings: [booking] } })
    expect(screen.getByText(/sign in to view your bookings/i)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login?returnTo=%2Fmy-bookings')
    expect(screen.queryByText('Evening Concert')).not.toBeInTheDocument()
  })

  it('asks a signed-out visitor to sign in', () => {
    renderBookings()
    expect(screen.getByText(/sign in to view your bookings/i)).toBeInTheDocument()
  })

  it('explains when the booking history service is not connected', () => {
    renderBookings({ authStatus: 'authenticated', bookingState: { status: 'not-connected' } })
    expect(screen.getByText(/booking history is not available yet/i)).toBeInTheDocument()
  })

  it('renders supplied bookings with their historical totals and statuses', () => {
    renderBookings({ authStatus: 'authenticated', bookingState: { status: 'available', bookings: [booking, { ...booking, id: 'booking-43', status: 'cancelled' }] } })
    expect(screen.getAllByText('Evening Concert')).toHaveLength(2)
    expect(screen.getByText('booking-42')).toBeInTheDocument()
    expect(screen.getByText('booking-43')).toBeInTheDocument()
    expect(screen.getAllByText('2 tickets')).toHaveLength(2)
    expect(screen.getAllByText('₹500')).toHaveLength(2)
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(within(screen.getAllByRole('article').find(card => card.textContent?.includes('booking-43'))!).getByText('Cancelled')).toBeInTheDocument()
  })

  it('shows an empty history with a route back to events', () => {
    renderBookings({ authStatus: 'authenticated', bookingState: { status: 'available', bookings: [] } })
    expect(screen.getByText('You have no bookings yet.')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: /explore events/i })).toHaveAttribute('href', '/')
  })

  it('supports supplied loading and error states with a real retry callback', async () => {
    const retry = vi.fn()
    const { unmount } = render(<MemoryRouter initialEntries={['/my-bookings']}><App authStatus="authenticated" bookingState={{ status: 'loading' }} /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/loading your bookings/i)
    unmount()
    renderBookings({ authStatus: 'authenticated', bookingState: { status: 'error', message: 'Bookings could not be loaded.', onRetry: retry } })
    expect(screen.getByRole('alert')).toHaveTextContent('Bookings could not be loaded.')
    await userEvent.setup().click(screen.getByRole('button', { name: /retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('links an actual booking confirmation to My Bookings', async () => {
    render(<MemoryRouter><BookingPanel event={{ id: 'event-1', eventCode: 'EVT-1', name: 'Evening Concert', venue: 'River Hall', category: 'Music', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250, availableSeats: 2 }} now={new Date('2028-06-01T00:00:00Z')} authStatus="authenticated" onSubmit={async () => ({ ok: true, booking: { id: 'booking-42', eventName: 'Evening Concert', tickets: 1, totalPrice: 250, status: 'confirmed' } })} /></MemoryRouter>)
    await userEvent.setup().click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(await screen.findByRole('link', { name: /view my bookings/i })).toHaveAttribute('href', '/my-bookings')
  })
})
