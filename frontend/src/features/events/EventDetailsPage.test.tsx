import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Event } from './event.types'

const event: Event = {
  id: 'event-17', eventCode: 'EVT-17', name: 'Evening Concert',
  venue: 'Riverside Hall', category: 'Music', dateTime: '2028-06-02T18:30:00Z',
  ticketPrice: 250, availableSeats: 12,
}

function renderAt(path: string, eventState: Parameters<typeof App>[0]['eventState'] = { status: 'ready', events: [event] }) {
  render(<MemoryRouter initialEntries={[path]}><App eventState={eventState} /></MemoryRouter>)
  return userEvent.setup()
}

it('shows the same uploaded cover on the event details page', () => {
  const coverImage = 'data:image/webp;base64,AAAA'
  renderAt('/events/event-17', { status: 'ready', events: [{ ...event, coverImage }] })
  expect(screen.getByRole('presentation')).toHaveAttribute('src', coverImage)
})

it('disables confirmation when a displayed event starts', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2028-06-02T18:29:59Z'))
    render(<MemoryRouter initialEntries={['/events/event-17']}>
      <App authStatus="authenticated" onBook={vi.fn()} eventState={{ status: 'ready', events: [event] }} />
    </MemoryRouter>)
    const confirm = screen.getByRole('button', { name: /confirm booking/i })
    expect(confirm).toBeEnabled()
    act(() => vi.advanceTimersByTime(1000))
    expect(confirm).toBeDisabled()
  } finally {
    vi.useRealTimers()
  }
})

describe('event details and navigation', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-06-01T12:00:00Z')))
  afterEach(() => vi.useRealTimers())

  it('opens details from an event card and returns to the event listing', async () => {
    const user = renderAt('/')
    await user.click(screen.getByRole('link', { name: /view details for evening concert/i }))
    expect(screen.getByRole('heading', { level: 1, name: 'Evening Concert' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /back to events/i }))
    expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
  })

  it('resolves a direct details link from supplied data and displays all assessment fields', () => {
    renderAt('/events/event-17')
    const main = screen.getByRole('main')
    expect(screen.getByRole('heading', { level: 1, name: 'Evening Concert' })).toBeInTheDocument()
    expect(main).toHaveTextContent('EVT-17')
    expect(main).toHaveTextContent('Music')
    expect(main).toHaveTextContent('Riverside Hall')
    expect(main).toHaveTextContent('02 Jun 2028')
    expect(main).toHaveTextContent('6:30 pm')
    expect(main).toHaveTextContent('₹250')
    expect(main).toHaveTextContent('12 seats available')
  })

  it('keeps sold-out event details viewable', () => {
    renderAt('/events/event-17', { status: 'ready', events: [{ ...event, availableSeats: 0 }] })
    expect(screen.getByRole('heading', { level: 1, name: 'Evening Concert' })).toBeInTheDocument()
    expect(screen.getAllByText('Sold out').length).toBeGreaterThan(0)
  })

  it('distinguishes not-connected and loading states from not found', () => {
    const first = render(<MemoryRouter initialEntries={['/events/event-17']}><App eventState={{ status: 'not-connected' }} /></MemoryRouter>)
    expect(screen.getByText(/event details are unavailable until the event service is connected/i)).toBeInTheDocument()
    expect(screen.queryByText(/event not found/i)).not.toBeInTheDocument()
    first.unmount()
    renderAt('/events/event-17', { status: 'loading' })
    expect(screen.getByRole('status')).toHaveTextContent(/loading event details/i)
  })

  it('shows not found only when a supplied collection lacks the requested event', () => {
    renderAt('/events/missing', { status: 'ready', events: [event] })
    expect(screen.getByText(/event not found/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to events/i })).toHaveAttribute('href', '/')
  })

  it('shows supplied errors and only provides retry with a callback', async () => {
    const first = render(<MemoryRouter initialEntries={['/events/event-17']}><App eventState={{ status: 'error', message: 'Could not load event' }} /></MemoryRouter>)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load event')
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
    first.unmount()
    const retry = vi.fn()
    const user = renderAt('/events/event-17', { status: 'error', message: 'Could not load event', onRetry: retry })
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('passes a supplied authenticated booking service through the event route', async () => {
    const onBook = vi.fn().mockResolvedValue({ ok: true, booking: { id: 'booking-1', eventName: event.name, tickets: 1, totalPrice: 250, status: 'confirmed' } })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/events/event-17']}><App eventState={{ status: 'ready', events: [event] }} authStatus="authenticated" onBook={onBook} /></MemoryRouter>)
    await user.click(screen.getByRole('button', { name: /confirm booking/i }))
    expect(onBook).toHaveBeenCalledExactlyOnceWith({ eventId: 'event-17', tickets: 1 })
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
  })
})
