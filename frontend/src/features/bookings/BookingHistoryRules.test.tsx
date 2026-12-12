import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'

const now = new Date('2028-06-02T18:30:00Z')
const upcoming = { id: 'upcoming-1', eventId: 'event-1', eventName: 'Tomorrow Concert', eventVenue: 'River Hall', eventDateTime: '2028-06-03T18:30:00Z', tickets: 2, unitPrice: 200, totalPrice: 400, createdAt: '2028-05-01T12:00:00Z', status: 'confirmed' as const }
const past = { ...upcoming, id: 'past-1', eventName: 'Yesterday Concert', eventDateTime: '2028-06-01T18:30:00Z' }
const boundary = { ...upcoming, id: 'boundary-1', eventName: 'Starting Concert', eventDateTime: now.toISOString() }
const cancelled = { ...upcoming, id: 'cancelled-1', eventName: 'Cancelled Concert', status: 'cancelled' as const }
const bookings = [upcoming, past, boundary, cancelled]

function renderHistory(extra: Record<string, unknown> = {}) {
  render(<MemoryRouter initialEntries={['/my-bookings']}><App authStatus="authenticated" bookingState={{ status: 'available', bookings }} now={now} {...extra} /></MemoryRouter>)
  return userEvent.setup()
}

describe('booking filters and cancellation eligibility', () => {
  it('shows all supplied bookings, including cancelled history', () => {
    renderHistory()
    expect(screen.getAllByRole('article')).toHaveLength(4)
    expect(screen.getByText('Cancelled Concert')).toBeInTheDocument()
  })

  it('filters upcoming, past and cancelled bookings at the exact start boundary', async () => {
    const user = renderHistory()
    await user.click(screen.getByRole('button', { name: 'Upcoming' }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Tomorrow Concert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Past events' }))
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('Starting Concert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelled' }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Cancelled Concert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All bookings' }))
    expect(screen.getAllByRole('article')).toHaveLength(4)
  })

  it('offers cancellation only for a confirmed future booking even when its event is sold out', () => {
    renderHistory({ onCancel: vi.fn(), bookingState: { status: 'available', bookings: [{ ...upcoming, availableSeats: 0 }, past, boundary, cancelled] } })
    const cards = screen.getAllByRole('article')
    expect(within(cards.find(card => card.textContent?.includes('Tomorrow Concert'))!).getByRole('button', { name: /cancel booking/i })).toBeEnabled()
    for (const name of ['Yesterday Concert', 'Starting Concert', 'Cancelled Concert']) {
      expect(within(cards.find(card => card.textContent?.includes(name))!).queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    }
  })

  it('does not offer fake cancellation when the callback is missing', () => {
    renderHistory()
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    expect(screen.getByText(/cancellation service is not connected yet/i)).toBeInTheDocument()
  })

  it('shows a useful no-match state and returns to all bookings', async () => {
    const user = renderHistory({ bookingState: { status: 'available', bookings: [upcoming] } })
    await user.click(screen.getByRole('button', { name: 'Cancelled' }))
    expect(screen.getByText(/no bookings match this filter/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /show all bookings/i }))
    expect(screen.getByText('Tomorrow Concert')).toBeInTheDocument()
  })
})
