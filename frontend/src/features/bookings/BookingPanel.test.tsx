import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import BookingPanel from './BookingPanel'
import type { Event } from '../events/event.types'

const now = new Date('2028-06-01T12:00:00Z')
const event: Event = {
  id: 'event-1', eventCode: 'EVT-1', name: 'Evening Concert', venue: 'River Hall',
  category: 'Music', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250, availableSeats: 3,
}

describe('ticket selection and summary', () => {
  it('starts at one ticket and shows the event, price, seats and estimate', () => {
    render(<BookingPanel event={event} now={now} />)
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(1)
    expect(screen.getByText('Evening Concert')).toBeInTheDocument()
    expect(screen.getByText(/3 seats available/i)).toBeInTheDocument()
    expect(screen.getByText(/price per ticket/i).parentElement).toHaveTextContent('₹250')
    expect(screen.getByText(/estimated total/i).parentElement).toHaveTextContent('₹250')
    expect(screen.getByRole('button', { name: /decrease tickets/i })).toBeDisabled()
  })

  it('increases and decreases quantity and updates the estimated total', async () => {
    const user = userEvent.setup()
    render(<BookingPanel event={event} now={now} />)
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(2)
    expect(screen.getByText(/estimated total/i).parentElement).toHaveTextContent('₹500')
    await user.click(screen.getByRole('button', { name: /decrease tickets/i }))
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(1)
  })

  it('stops increasing at the exact seat count', async () => {
    const user = userEvent.setup()
    render(<BookingPanel event={event} now={now} />)
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(3)
    expect(screen.getByRole('button', { name: /increase tickets/i })).toBeDisabled()
  })

  it.each(['0', '-1', '1.5'])('rejects an invalid quantity of %s', async (quantity) => {
    const user = userEvent.setup()
    render(<BookingPanel event={event} now={now} />)
    const input = screen.getByRole('spinbutton', { name: /ticket quantity/i })
    await user.clear(input)
    await user.type(input, quantity)
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number between 1 and 3/i)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/whole number between 1 and 3/i)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    await user.clear(input)
    await user.type(input, '2')
    expect(input).not.toHaveAttribute('aria-invalid', 'true')
    expect(input).not.toHaveAccessibleDescription()
  })

  it('revalidates an existing selection when available seats decrease', async () => {
    const user = userEvent.setup()
    const view = render(<BookingPanel event={event} now={now} />)
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    view.rerender(<BookingPanel event={{ ...event, availableSeats: 1 }} now={now} />)
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(2)
    expect(screen.getByRole('alert')).toHaveTextContent(/only 1 seat is available/i)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
  })

  it('prevents booking for sold-out and started events, including the exact start time', () => {
    const view = render(<BookingPanel event={{ ...event, availableSeats: 0 }} now={now} />)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
    expect(screen.getByText('Sold out')).toBeInTheDocument()
    view.rerender(<BookingPanel event={{ ...event, dateTime: now.toISOString() }} now={now} />)
    expect(screen.getByText('Event started')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
  })

  it('calculates paise without floating-point drift', async () => {
    const user = userEvent.setup()
    render(<BookingPanel event={{ ...event, ticketPrice: 0.1 }} now={now} />)
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    expect(screen.getByText(/estimated total/i).parentElement).toHaveTextContent('₹0.30')
  })

  it('resets quantity when a different event is supplied', async () => {
    const user = userEvent.setup()
    const view = render(<BookingPanel event={event} now={now} />)
    await user.click(screen.getByRole('button', { name: /increase tickets/i }))
    view.rerender(<BookingPanel event={{ ...event, id: 'event-2', name: 'Art Fair' }} now={now} />)
    expect(screen.getByRole('spinbutton', { name: /ticket quantity/i })).toHaveValue(1)
  })
})
