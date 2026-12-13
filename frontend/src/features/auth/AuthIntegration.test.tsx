import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { AuthProvider } from './AuthContext'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('live authentication', () => {
  it.each([['User', 'USER', 'Your next experience awaits.'], ['Admin', 'ADMIN', 'Dashboard']])(
    'opens the %s demo without credentials and keeps protected calls in the demo',
    async (label, role, heading) => {
      vi.stubEnv('VITE_ENABLE_DEMO', 'true')
      const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/auth/login')
        ? { user: { name: 'Demo', role }, accessToken: 'demo-token' }
        : { events: [] })))
      vi.stubGlobal('fetch', fetcher)
      render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
      await userEvent.setup().click(screen.getByRole('button', { name: 'Demo ' + label }))
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/\/demo\/api\/auth\/login$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ role }) }))
      expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/\/demo\/api\/(admin\/)?events$/),
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer demo-token' }) }))
    })

  it('keeps the regular sign-in form usable when demo access is disabled', () => {
    vi.stubEnv('VITE_ENABLE_DEMO', 'false')
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /demo/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('explains that registration creates a customer account and admins use separate provisioning', () => {
    render(<MemoryRouter initialEntries={['/register']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    expect(screen.getByText(/registration creates a customer account/i)).toBeInTheDocument()
    expect(screen.getByText(/administrator accounts are set up separately/i)).toBeInTheDocument()
  })

  it('shows a connection error when the backend is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not connect to the server/i)
  })

  it('signs out when a protected request returns 401', async () => {
    const fetcher = vi.fn((url: string) => Promise.resolve(url.includes('/api/auth/login')
      ? new Response(JSON.stringify({ user: { id: '1', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' }), { status: 200 })
      : new Response(JSON.stringify({ error: { code: 'INVALID_TOKEN', message: 'Session expired.' } }), { status: 401 })))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /log out/i })).not.toBeInTheDocument()
  })
  it('registers only account fields and redirects to login after success', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { id: '1', name: 'Alex', email: 'alex@example.com', role: 'USER' } }), { status: 201 }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/register']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /full name/i }), 'Alex')
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/^confirm password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^create account$/i }))
    expect(await screen.findByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ name: 'Alex', email: 'alex@example.com', password: 'password123' })
  })

  it('logs in, shows account navigation and logs out', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { id: '1', name: 'Alex', email: 'alex@example.com', role: 'USER' }, accessToken: 'jwt' }), { status: 200 }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login?returnTo=%2Fmy-bookings']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByRole('heading', { name: 'My Bookings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /log out/i }))
    expect(screen.getByText(/sign in to view your bookings/i)).toBeInTheDocument()
  })
})
