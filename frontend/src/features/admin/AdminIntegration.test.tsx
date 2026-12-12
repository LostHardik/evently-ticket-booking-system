import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../../App'

afterEach(() => vi.unstubAllGlobals())

it('opens an authenticated administrator dashboard with real event data', async () => {
  const event = { id: 'event-1', eventCode: 'JAZZ-1', name: 'Jazz Night', venue: 'City Hall', category: 'Music', dateTime: '2099-06-01T18:00:00.000Z', ticketPrice: 12.34, availableSeats: 8 }
  const fetcher = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
    url.includes('/api/auth/login') ? { user: { id: 'a', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' }, accessToken: 'admin-jwt' }
      : { events: [event] }
  ), { status: 200 })))
  vi.stubGlobal('fetch', fetcher)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/login?returnTo=%2Fadmin']}><App /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: /email/i }), 'admin@example.com')
  await user.type(screen.getByLabelText(/^password$/i), 'password123')
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
  expect(fetcher.mock.calls.some(([url]) => url.endsWith('/api/admin/events'))).toBe(true)
})
