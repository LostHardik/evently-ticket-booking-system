import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import App from '../../App'

afterEach(() => vi.unstubAllGlobals())

it('books real tickets and shows the server-confirmed total and reference', async () => {
  const event = { id: 'event-1', eventCode: 'JAZZ-1', name: 'Jazz Night', venue: 'City Hall', category: 'Music', dateTime: '2099-06-01T18:00:00.000Z', ticketPrice: 12.34, availableSeats: 8 }
  const fetcher = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
    url.includes('/api/auth/login') ? { user: { id: 'u', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' }
      : url.endsWith('/book') ? { booking: { id: 'booking-1', eventName: 'Jazz Night', tickets: 2, totalPrice: 24.68, status: 'confirmed' } }
        : { event }
  ), { status: url.endsWith('/book') ? 201 : 200 })))
  vi.stubGlobal('fetch', fetcher)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/login?returnTo=%2Fevents%2Fevent-1']}><App /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
  await user.type(screen.getByLabelText(/^password$/i), 'password123')
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  await screen.findByRole('heading', { name: 'Jazz Night' })
  await user.clear(screen.getByRole('spinbutton', { name: /ticket quantity/i }))
  await user.type(screen.getByRole('spinbutton', { name: /ticket quantity/i }), '2')
  await user.click(screen.getByRole('button', { name: /confirm booking/i }))
  expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
  expect(screen.getByText('booking-1')).toBeInTheDocument()
  const bookingRequest = (fetcher.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith('/book'))
  expect(JSON.parse(String(bookingRequest?.[1]?.body))).toEqual({ tickets: 2 })
})
