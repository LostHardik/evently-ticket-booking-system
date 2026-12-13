import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'

const event = { id: 'event-1', eventCode: 'JAZZ-1', name: 'Real Jazz Night', venue: 'City Hall', category: 'Music', dateTime: '2099-06-01T18:00:00.000Z', ticketPrice: 12.34, availableSeats: 8 }
afterEach(() => vi.unstubAllGlobals())

describe('live event discovery', () => {
  it('keeps a refreshed protected event URL as the login return destination', () => {
    render(<MemoryRouter initialEntries={['/events/event-1']}><App /></MemoryRouter>)
    expect(screen.getByRole('link', { name: /sign in to continue/i })).toHaveAttribute('href', '/login?returnTo=%2Fevents%2Fevent-1')
  })
  it('loads events and sends search to the backend', async () => {
    const fetcher = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
      url.includes('/api/auth/login') ? { user: { id: 'u', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' } : { events: [event] }
    ), { status: 200 })))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByRole('heading', { name: 'Real Jazz Night' })).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'Jazz')
    expect(await screen.findByRole('heading', { name: 'Real Jazz Night' })).toBeInTheDocument()
    expect(fetcher.mock.calls.some(([url]) => url.includes('/api/events/search?') && url.includes('name=Jazz'))).toBe(true)
  })

  it('loads direct event details after sign-in', async () => {
    const fetcher = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
      url.includes('/api/auth/login') ? { user: { id: 'u', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' } : url.endsWith('/api/events') ? { events: [event] } : { event }
    ), { status: 200 })))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login?returnTo=%2Fevents%2Fevent-1']}><App /></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByRole('heading', { name: 'Real Jazz Night' })).toBeInTheDocument()
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('/api/events/event-1'))).toBe(true)
    await user.click(screen.getByRole('link', { name: /explore events/i }))
    expect(screen.getByRole('heading', { name: 'Upcoming Events' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
  })
})
