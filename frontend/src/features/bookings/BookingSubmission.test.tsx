import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import BookingPanel from './BookingPanel'
import type { Event } from '../events/event.types'

const event: Event = {
  id: 'event-1', eventCode: 'EVT-1', name: 'Evening Concert', venue: 'River Hall',
  category: 'Music', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250, availableSeats: 3,
}
const now = new Date('2028-06-01T12:00:00Z')
const confirmation = { id: 'booking-42', eventName: 'Evening Concert', tickets: 2, totalPrice: 500, status: 'confirmed' as const }

function renderPanel(props: Record<string, unknown> = {}) {
  render(<MemoryRouter><BookingPanel event={event} now={now} {...props} /></MemoryRouter>)
  return userEvent.setup()
}

describe('booking submission and result states', () => {
  it('blocks unauthenticated customers and provides sign-in navigation', () => {
    const onSubmit = vi.fn()
    renderPanel({ authStatus: 'signed-out', onSubmit })
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(screen.getByRole('link', { name: /sign in to book/i })).toHaveAttribute('href', '/login?returnTo=%2Fevents%2Fevent-1')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not create a booking when the service is missing', () => {
    renderPanel({ authStatus: 'authenticated' })
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(screen.getByText(/booking service is not connected yet/i)).toBeInTheDocument()
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument()
  })

  it('rejects an invalid quantity before calling the booking service', async () => {
    const onSubmit = vi.fn()
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    const input = screen.getByRole('spinbutton', { name: /ticket quantity/i })
    await user.clear(input)
    await user.type(input, '1.5')
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends only the event identifier and ticket count, then displays the returned confirmation', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true, booking: confirmation })
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ eventId: 'event-1', tickets: 2 })
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
    expect(screen.getByText('booking-42')).toBeInTheDocument()
    expect(screen.getByText('Evening Concert')).toBeInTheDocument()
    expect(screen.getByText(/2 tickets/i)).toBeInTheDocument()
    expect(screen.getByText('₹500')).toBeInTheDocument()
    expect(screen.getByText('confirmed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to events/i })).toHaveAttribute('href', '/')
  })

  it('prevents repeated submissions while the callback is pending', async () => {
    let resolveRequest: (value: unknown) => void = () => {}
    const onSubmit = vi.fn().mockImplementation(() => new Promise((resolve) => { resolveRequest = resolve }))
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(/booking in progress/i)
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    resolveRequest({ ok: true, booking: { ...confirmation, tickets: 1, totalPrice: 250 } })
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
  })

  it('shows an insufficient-seats failure, updates availability, and permits a corrected retry', async () => {
    const onSubmit = vi.fn()
      .mockResolvedValueOnce({ ok: false, reason: 'INSUFFICIENT_SEATS', availableSeats: 1 })
      .mockResolvedValueOnce({ ok: true, booking: { ...confirmation, tickets: 1, totalPrice: 250 } })
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/only 1 seat is available/i)
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(2)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument()
    const input = screen.getByRole('spinbutton', { name: /ticket quantity/i })
    await user.clear(input)
    await user.type(input, '1')
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(onSubmit).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
  })

  it('shows a safe message for a failed request and restores the submit control', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('database password leaked in stack trace'))
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/booking request failed/i))
    expect(screen.getByRole('alert')).not.toHaveTextContent(/database password/i)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeEnabled()
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument()
  })

  it.each([
    ['AUTH_REQUIRED', /sign in is required/i],
    ['SOLD_OUT', /event is sold out/i],
    ['EVENT_STARTED', /event has started/i],
    ['EVENT_NOT_FOUND', /event is no longer available/i],
    ['REQUEST_FAILED', /booking request failed/i],
  ])('shows the supplied %s failure without confirming a booking', async (reason, message) => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: false, reason })
    const user = renderPanel({ authStatus: 'authenticated', onSubmit })
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument()
    if (reason !== 'REQUEST_FAILED') expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
  })

  it('rechecks start time when the customer submits', async () => {
    let currentTime = now
    const onSubmit = vi.fn()
    const user = renderPanel({ authStatus: 'authenticated', onSubmit, getNow: () => currentTime })
    currentTime = new Date(event.dateTime)
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/event has started/i)
  })
})
