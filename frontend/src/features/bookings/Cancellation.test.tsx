import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { CancelBooking } from './booking.types'

const booking = { id: 'booking-42', eventId: 'event-1', eventName: 'Evening Concert', eventVenue: 'River Hall', eventDateTime: '2028-06-02T18:30:00Z', tickets: 2, unitPrice: 250, totalPrice: 500, createdAt: '2028-05-25T10:00:00Z', status: 'confirmed' as const }
const now = new Date('2028-06-01T12:00:00Z')

function renderCancellation(onCancel: CancelBooking, extra: Record<string, unknown> = {}) {
  render(<MemoryRouter initialEntries={['/my-bookings']}><App authStatus="authenticated" bookingState={{ status: 'available', bookings: [booking] }} now={now} getNow={() => now} onCancel={onCancel} {...extra} /></MemoryRouter>)
  return userEvent.setup()
}

describe('booking cancellation', () => {
  it('opens an accessible confirmation and keeps the booking without submitting', async () => {
    const onCancel = vi.fn()
    const user = renderCancellation(onCancel)
    const trigger = screen.getByRole('button', { name: 'Cancel booking' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Cancel booking?' })
    expect(within(dialog).getByText('Evening Concert')).toBeInTheDocument()
    expect(within(dialog).getByText('booking-42')).toBeInTheDocument()
    expect(within(dialog).getByText(/2 tickets/i)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /confirm cancellation/i })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: /keep booking/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('dismisses with Escape and preserves the confirmed booking', async () => {
    const onCancel = vi.fn()
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('article')).getByText('Confirmed')).toBeInTheDocument()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('submits only the booking identifier and keeps a successful cancellation in history', async () => {
    const onCancel = vi.fn().mockResolvedValue({ ok: true, booking: { ...booking, status: 'cancelled' } })
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    expect(onCancel).toHaveBeenCalledExactlyOnceWith({ bookingId: 'booking-42' })
    expect(await screen.findByRole('status')).toHaveTextContent(/booking cancelled/i)
    expect(within(screen.getByRole('article')).getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('booking-42')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
  })

  it('prevents duplicate requests while cancellation is pending', async () => {
    let resolveRequest: (value: unknown) => void = () => {}
    const onCancel = vi.fn().mockImplementation(() => new Promise(resolve => { resolveRequest = resolve }))
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    expect(screen.getByRole('button', { name: /confirm cancellation/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /keep booking/i })).toBeDisabled()
    expect(screen.getByRole('dialog')).toHaveFocus()
    expect(onCancel).toHaveBeenCalledTimes(1)
    resolveRequest({ ok: true, booking: { ...booking, status: 'cancelled' } })
    expect(await screen.findByText(/booking cancelled successfully/i)).toBeInTheDocument()
  })

  it('rechecks the event start time before submission', async () => {
    let currentTime = now
    const onCancel = vi.fn()
    const user = renderCancellation(onCancel, { getNow: () => currentTime })
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    currentTime = new Date(booking.eventDateTime)
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/event has started/i)
  })

  it.each([
    ['AUTH_REQUIRED', /sign in is required/i],
    ['BOOKING_NOT_FOUND', /booking could not be found/i],
    ['NOT_PERMITTED', /cancellation is not permitted/i],
    ['ALREADY_CANCELLED', /already cancelled/i],
    ['EVENT_STARTED', /event has started/i],
    ['REQUEST_FAILED', /cancellation request failed/i],
  ])('shows a safe %s failure and leaves the booking confirmed', async (reason, message) => {
    const onCancel = vi.fn().mockResolvedValue({ ok: false, reason })
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(within(screen.getByRole('article')).getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /confirm cancellation/i })).toBeEnabled()
    expect(screen.getByRole('button', { name: /confirm cancellation/i })).toHaveFocus()
    expect(screen.queryByText(/booking cancelled successfully/i)).not.toBeInTheDocument()
  })

  it('handles thrown service errors without exposing internals or changing status', async () => {
    const onCancel = vi.fn().mockRejectedValue(new Error('database password'))
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/cancellation request failed/i))
    expect(screen.getByRole('alert')).not.toHaveTextContent('database password')
    expect(within(screen.getByRole('article')).getByText('Confirmed')).toBeInTheDocument()
  })

  it('shows the backend cancellation error when one is provided', async () => {
    const onCancel = vi.fn().mockResolvedValue({ ok: false, reason: 'REQUEST_FAILED', message: 'Seat inventory changed. Please retry.' })
    const user = renderCancellation(onCancel)
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Seat inventory changed. Please retry.')
    expect(within(screen.getByRole('article')).getByText('Confirmed')).toBeInTheDocument()
  })
})
