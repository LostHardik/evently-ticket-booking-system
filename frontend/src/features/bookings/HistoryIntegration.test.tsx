import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../../App'

afterEach(() => vi.unstubAllGlobals())

it('loads real booking history and cancels only after backend confirmation', async () => {
  const booking = { id: 'booking-1', eventId: 'event-1', eventName: 'Jazz Night', eventVenue: 'City Hall', eventCategory: 'Music', eventDateTime: '2099-06-01T18:00:00.000Z', tickets: 2, unitPrice: 12.34, totalPrice: 24.68, createdAt: '2026-01-01T10:00:00.000Z', status: 'confirmed' }
  const fetcher = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
    url.includes('/api/auth/login') ? { user: { id: 'u', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' }
      : url.endsWith('/cancel') ? { booking: { ...booking, status: 'cancelled' } } : { bookings: [booking] }
  ), { status: 200 })))
  vi.stubGlobal('fetch', fetcher)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/login?returnTo=%2Fmy-bookings']}><App /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
  await user.type(screen.getByLabelText(/^password$/i), 'password123')
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  expect(await screen.findByText('booking-1')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /cancel booking/i }))
  await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))
  expect(await screen.findByText(/booking cancelled successfully/i)).toBeInTheDocument()
  expect(fetcher.mock.calls.some(([url]) => url.endsWith('/api/bookings/booking-1/cancel'))).toBe(true)
})
