import { fireEvent, render, screen } from '@testing-library/react'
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

it('creates an event using the backend contract', async () => {
  const event = { id: 'event-2', eventCode: 'JAZZ-2', name: 'Jazz Night', venue: 'City Hall', category: 'Music', dateTime: '2099-06-01T18:00:00.000Z', ticketPrice: 12.34, availableSeats: 8 }
  const fetcher = vi.fn((url: string, _options?: RequestInit) => Promise.resolve(new Response(JSON.stringify(
    url.includes('/api/auth/login') ? { user: { id: 'a', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' }, accessToken: 'admin-jwt' }
      : url.endsWith('/api/events') ? { event } : { events: [] }
  ), { status: url.endsWith('/api/events') ? 201 : 200 })))
  vi.stubGlobal('fetch', fetcher)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/login?returnTo=%2Fadmin%2Fevents%2Fnew']}><App /></MemoryRouter>)
  await user.type(screen.getByRole('textbox', { name: /email/i }), 'admin@example.com')
  await user.type(screen.getByLabelText(/^password$/i), 'password123')
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  await screen.findByRole('heading', { name: 'Create event' })
  fireEvent.change(screen.getByRole('textbox', { name: 'Event name' }), { target: { value: 'Jazz Night' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Event code' }), { target: { value: 'JAZZ-2' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Category' }), { target: { value: 'Music' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Venue' }), { target: { value: 'City Hall' } })
  fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2099-06-01' } })
  fireEvent.change(screen.getByLabelText('Event time'), { target: { value: '18:00' } })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Ticket price (INR)' }), { target: { value: '12.34' } })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Initial available seats' }), { target: { value: '8' } })
  await user.click(screen.getByRole('button', { name: 'Create event' }))
  const call = fetcher.mock.calls.find(([url]) => url.endsWith('/api/events'))
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({ name: 'Jazz Night', eventCode: 'JAZZ-2', category: 'Music', venue: 'City Hall', dateTime: '2099-06-01T18:00:00.000Z', ticketPrice: 12.34, availableSeats: 8 })
})
