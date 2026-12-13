import type { ReactElement } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import EventCard from './EventCard'
import EventGrid from './EventGrid'
import type { Event } from './event.types'

const now = new Date('2026-06-01T12:00:00Z')
const event: Event = {
  id: 'event-1', eventCode: 'EVT-001', name: 'Evening Concert',
  venue: 'Riverside Hall', category: 'Music', dateTime: '2026-06-02T18:30:00Z',
  ticketPrice: 250, availableSeats: 12,
}

function renderWithRouter(element: ReactElement) {
  return render(element, { wrapper: MemoryRouter })
}

describe('EventCard', () => {
  it.each([['Music', 'concert'], [' theatre ', 'theatre'], ['Unlisted', 'venue']])(
    'shows the assigned decorative cover for %s', (category, cover) => {
      renderWithRouter(<EventCard event={{ ...event, category, coverImage: `/events/${cover}.webp` }} now={now} />)
      const photo = screen.getByRole('presentation')
      expect(photo).toHaveAttribute('src', `/events/${cover}.webp`)
      expect(photo).toHaveAttribute('alt', '')
    })
  it('uses the uploaded cover even when the category has a matching photo', () => {
    const coverImage = 'data:image/webp;base64,AAAA'
    renderWithRouter(<EventCard event={{ ...event, coverImage }} now={now} />)
    expect(screen.getByRole('presentation')).toHaveAttribute('src', coverImage)
  })

  it.each(['Sports', 'jjj'])('does not guess a photograph for %s', category => {
    renderWithRouter(<EventCard event={{ ...event, category }} now={now} />)
    expect(screen.getByRole('presentation')).toHaveAttribute('src', '/events/placeholder.svg')
  })

  it('disables an open card when the event starts without a page refresh', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2028-06-02T18:29:59Z'))
      renderWithRouter(<EventCard event={{ ...event, dateTime: '2028-06-02T18:30:00Z' }} onBook={vi.fn()} />)
      const book = screen.getByRole('button', { name: /book tickets/i })
      expect(book).toBeEnabled()
      act(() => vi.advanceTimersByTime(1000))
      expect(book).toBeDisabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the supplied event details, date, price and seats', () => {
    renderWithRouter(<EventCard event={event} now={now} onBook={() => {}} />)
    const card = screen.getByRole('article', { name: /evening concert/i })
    expect(card).toHaveTextContent('Music')
    expect(card).toHaveTextContent('Riverside Hall')
    expect(card).toHaveTextContent('02 Jun 2026')
    expect(card).toHaveTextContent('6:30 pm')
    expect(card).toHaveTextContent('₹250')
    expect(card).toHaveTextContent('12 seats available')
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeEnabled()
  })

  it('invokes the booking callback with the supplied event when eligible', async () => {
    const onBook = vi.fn()
    renderWithRouter(<EventCard event={event} now={now} onBook={onBook} />)
    await userEvent.setup().click(screen.getByRole('button', { name: /book tickets/i }))
    expect(onBook).toHaveBeenCalledExactlyOnceWith(event)
  })

  it('marks zero-seat events sold out and disables booking', () => {
    renderWithRouter(<EventCard event={{ ...event, availableSeats: 0 }} now={now} onBook={() => {}} />)
    expect(screen.getByText('Sold out')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled()
  })

  it.each(['2026-05-31T18:30:00Z', '2026-06-01T12:00:00Z'])('disables booking when the event starts at %s', (dateTime) => {
    renderWithRouter(<EventCard event={{ ...event, dateTime }} now={now} onBook={() => {}} />)
    expect(screen.getByText('Event started')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled()
  })

  it('keeps booking unavailable when no callback is connected', () => {
    renderWithRouter(<EventCard event={event} now={now} />)
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled()
    expect(screen.getByText(/booking is not available yet/i)).toBeInTheDocument()
  })
})

describe('EventGrid', () => {
  it('renders one card per supplied event', () => {
    renderWithRouter(<EventGrid events={[event, { ...event, id: 'event-2', name: 'Art Workshop' }]} now={now} />)
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByRole('article', { name: /art workshop/i })).toBeInTheDocument()
  })

  it('shows an empty message when the supplied collection has no events', () => {
    renderWithRouter(<EventGrid events={[]} now={now} />)
    expect(screen.getByText(/no upcoming events/i)).toBeInTheDocument()
  })
})
