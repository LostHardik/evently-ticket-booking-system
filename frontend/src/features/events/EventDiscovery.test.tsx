import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from '../home/HomePage'
import type { Event } from './event.types'

const events: Event[] = [
  { id: '1', eventCode: 'A', name: 'Jazz Night', venue: 'River Hall', category: 'Music', dateTime: '2027-06-01T20:00:00Z', ticketPrice: 0, availableSeats: 5 },
  { id: '2', eventCode: 'B', name: 'Art Fair', venue: 'Central Gallery', category: 'Arts', dateTime: '2027-06-15T11:00:00Z', ticketPrice: 250, availableSeats: 8 },
  { id: '3', eventCode: 'C', name: 'Rock Concert', venue: 'River Hall', category: 'Music', dateTime: '2027-06-30T19:00:00Z', ticketPrice: 500, availableSeats: 2 },
]

function renderHome(eventState: Parameters<typeof HomePage>[0]['eventState'] = { status: 'ready', events }) {
  render(<MemoryRouter><HomePage eventState={eventState} /></MemoryRouter>)
  return userEvent.setup()
}

beforeEach(() => vi.setSystemTime(new Date('2026-06-01T12:00:00Z')))
afterEach(() => vi.useRealTimers())

describe('event discovery on the homepage', () => {
  it('opens event details from an available card booking action', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><Routes>
      <Route path="/" element={<HomePage eventState={{ status: 'ready', events }} />} />
      <Route path="/events/:eventId" element={<p>Event details route</p>} />
    </Routes></MemoryRouter>)
    await user.click(within(screen.getByRole('article', { name: 'Jazz Night' })).getByRole('button', { name: /book tickets/i }))
    expect(screen.getByText('Event details route')).toBeInTheDocument()
  })

  it('uses the header search to filter supplied events by name', async () => {
    const user = renderHome()
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), '  JAZZ  ')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('article', { name: 'Jazz Night' })).toBeInTheDocument()
    expect(screen.getByText(/1 event found/i)).toBeInTheDocument()
  })

  it('offers unique categories and combines category, venue, date and price controls', async () => {
    const user = renderHome()
    const category = screen.getByRole('combobox', { name: /category/i })
    expect(within(category).getAllByRole('option')).toHaveLength(3)
    await user.selectOptions(category, 'Music')
    await user.type(screen.getByRole('searchbox', { name: /venue/i }), 'river')
    await user.type(screen.getByLabelText(/start date/i), '2027-06-30')
    await user.type(screen.getByLabelText(/end date/i), '2027-06-30')
    await user.type(screen.getByRole('spinbutton', { name: /minimum price/i }), '500')
    await user.type(screen.getByRole('spinbutton', { name: /maximum price/i }), '500')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('article', { name: 'Rock Concert' })).toBeInTheDocument()
  })

  it('shows validation errors without applying invalid ranges, then clears all controls', async () => {
    const user = renderHome()
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'Jazz')
    await user.type(screen.getByLabelText(/start date/i), '2027-06-30')
    await user.type(screen.getByLabelText(/end date/i), '2027-06-01')
    expect(screen.getByRole('alert')).toHaveTextContent(/end date must be on or after/i)
    expect(screen.getByLabelText(/end date/i)).toHaveAccessibleDescription(/end date must be on or after/i)
    await user.type(screen.getByLabelText(/minimum price/i), '25')
    await user.type(screen.getByLabelText(/maximum price/i), '10')
    expect(screen.getByLabelText(/maximum price/i)).toHaveAccessibleDescription(/maximum price must be at least/i)
    await user.click(screen.getByRole('button', { name: /clear all filters/i }))
    expect(screen.getByRole('searchbox', { name: /search events/i })).toHaveValue('')
    expect(screen.getByLabelText(/start date/i)).toHaveValue('')
    expect(screen.getByLabelText(/end date/i)).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  it('shows no matching events and offers a working clear action', async () => {
    const user = renderHome()
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'missing')
    expect(screen.getByText(/no matching events/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  it('distinguishes connected empty, not-connected, and loading states', () => {
    const { unmount } = render(<MemoryRouter><HomePage eventState={{ status: 'ready', events: [] }} /></MemoryRouter>)
    expect(screen.getByText(/no upcoming events are available/i)).toBeInTheDocument()
    unmount()
    const notConnected = render(<MemoryRouter><HomePage /></MemoryRouter>)
    expect(screen.getByText(/event service is not connected yet/i)).toBeInTheDocument()
    notConnected.unmount()
    render(<MemoryRouter><HomePage eventState={{ status: 'loading' }} /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i)
  })

  it('shows supplied errors and only offers retry with a callback', async () => {
    const retry = vi.fn()
    const first = render(<MemoryRouter><HomePage eventState={{ status: 'error', message: 'Unable to load events' }} /></MemoryRouter>)
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load events')
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
    first.unmount()
    const user = renderHome({ status: 'error', message: 'Unable to load events', onRetry: retry })
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('exposes an accessible filter toggle', async () => {
    const user = renderHome()
    const toggle = screen.getByRole('button', { name: /^filters$/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })
})
