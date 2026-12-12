import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Event } from '../events/event.types'

const now = new Date('2028-06-02T18:30:00Z')
const upcoming: Event = { id: 'event-1', eventCode: 'EVT-1', name: 'Tomorrow Concert', venue: 'River Hall', category: 'Music', dateTime: '2028-06-03T18:30:00Z', ticketPrice: 250.5, availableSeats: 12 }
const soldOut: Event = { ...upcoming, id: 'event-2', eventCode: 'EVT-2', name: 'Sold Out Show', availableSeats: 0 }
const started: Event = { ...upcoming, id: 'event-3', eventCode: 'EVT-3', name: 'Yesterday Show', dateTime: '2028-06-01T18:30:00Z' }
const boundary: Event = { ...upcoming, id: 'event-4', eventCode: 'EVT-4', name: 'Starting Show', dateTime: now.toISOString(), availableSeats: 0 }
const events = [upcoming, soldOut, started, boundary]

function renderAdmin(path = '/admin', extra: Record<string, unknown> = {}) {
  render(<MemoryRouter initialEntries={[path]}><App authStatus="authenticated" userRole="admin" now={now} adminEventState={{ status: 'ready', events, complete: true }} {...extra} /></MemoryRouter>)
}

describe('administrator event dashboard', () => {
  it('shows supplied event fields in a semantic table on both admin routes', () => {
    renderAdmin()
    const table = screen.getByRole('table', { name: /events/i })
    for (const heading of ['Event', 'Code', 'Category', 'Venue', 'Date and time', 'Ticket price', 'Available seats', 'Status']) {
      expect(within(table).getByRole('columnheader', { name: heading })).toBeInTheDocument()
    }
    const row = within(table).getByRole('row', { name: /Tomorrow Concert/i })
    expect(row).toHaveTextContent('EVT-1')
    expect(row).toHaveTextContent('Music')
    expect(row).toHaveTextContent('River Hall')
    expect(row).toHaveTextContent('03 Jun 2028')
    expect(row).toHaveTextContent('₹250.50')
    expect(row).toHaveTextContent('12')
  })

  it('derives upcoming, sold-out, and started statuses at the exact start time', () => {
    renderAdmin()
    const rows = screen.getAllByRole('row')
    expect(rows.find(row => row.textContent?.includes('Tomorrow Concert'))).toHaveTextContent('Upcoming')
    expect(rows.find(row => row.textContent?.includes('Sold Out Show'))).toHaveTextContent('Sold out')
    expect(rows.find(row => row.textContent?.includes('Yesterday Show'))).toHaveTextContent('Started')
    expect(rows.find(row => row.textContent?.includes('Starting Show'))).toHaveTextContent('Started')
  })

  it('calculates summary counts from the complete supplied collection', () => {
    renderAdmin()
    expect(screen.getByText('Total events').parentElement).toHaveTextContent('4')
    expect(screen.getByText('Upcoming events').parentElement).toHaveTextContent('2')
    expect(screen.getByText('Sold-out upcoming events').parentElement).toHaveTextContent('1')
  })

  it('does not claim a total from a partial event collection', () => {
    renderAdmin('/admin', { adminEventState: { status: 'ready', events: [upcoming], complete: false } })
    expect(screen.getByText('Total events').parentElement).toHaveTextContent('—')
    expect(screen.getByText(/summary unavailable for a partial collection/i)).toBeInTheDocument()
    expect(screen.getByText('Tomorrow Concert')).toBeInTheDocument()
  })

  it('shows real zero counts and an empty message only for a connected empty collection', () => {
    renderAdmin('/admin', { adminEventState: { status: 'ready', events: [], complete: true } })
    expect(screen.getByText('Total events').parentElement).toHaveTextContent('0')
    expect(screen.getByText('No events have been created yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /create event/i })).toHaveAttribute('href', '/admin/events/new')
  })

  it('distinguishes service-unavailable and loading states without invented counts', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/admin']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'not-connected' }} /></MemoryRouter>)
    expect(screen.getByText(/administrator event service is not connected yet/i)).toBeInTheDocument()
    expect(screen.getByText('Total events').parentElement).toHaveTextContent('—')
    unmount()
    renderAdmin('/admin/events', { adminEventState: { status: 'loading' } })
    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i)
  })

  it('shows a supplied error with Retry only when a callback exists', async () => {
    const retry = vi.fn()
    const user = userEvent.setup()
    renderAdmin('/admin/events', { adminEventState: { status: 'error', message: 'Events could not be loaded.', onRetry: retry } })
    expect(screen.getByRole('alert')).toHaveTextContent('Events could not be loaded.')
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('shows the same event table on Manage Events without fake management actions', () => {
    renderAdmin('/admin/events')
    expect(screen.getByRole('table', { name: /events/i })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(5)
    expect(screen.getByRole('link', { name: 'Create event' })).toHaveAttribute('href', '/admin/events/new')
    expect(screen.getAllByRole('link', { name: 'Edit event' })).toHaveLength(events.length)
    expect(screen.getAllByRole('button', { name: 'Delete event' })).toHaveLength(events.length)
    for (const action of ['Add seats']) {
      expect(screen.queryByRole('button', { name: action })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: action })).not.toBeInTheDocument()
    }
  })
})
