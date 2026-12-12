import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../../App'

function renderAdmin(path = '/admin', props: Record<string, unknown> = {}) {
  render(<MemoryRouter initialEntries={[path]}><App {...props} /></MemoryRouter>)
  return userEvent.setup()
}

describe('administrator access and layout', () => {
  it('keeps the public preview read-only and separate from protected admin routes', async () => {
    const user = renderAdmin('/admin-preview', { authStatus: 'authenticated', userRole: 'admin', adminDisplayName: 'Administrator', adminEventState: { status: 'ready', events: [], complete: true } })
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText(/preview only/i)).toBeInTheDocument()
    expect(screen.getByText(/administrator event service is not connected yet/i)).toBeInTheDocument()
    expect(screen.queryByText('Administrator')).not.toBeInTheDocument()
    expect(screen.queryByText(/no events have been created yet/i)).not.toBeInTheDocument()
    await user.click(within(screen.getByRole('navigation', { name: /administrator navigation/i })).getByRole('link', { name: /manage events/i }))
    expect(screen.getByRole('heading', { name: 'Manage Events' })).toBeInTheDocument()
    expect(screen.getByText(/preview only/i)).toBeInTheDocument()
  })

  it('explains when authentication is not connected without showing admin content', () => {
    renderAdmin()
    expect(screen.getByText(/authentication is not connected yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: /administrator navigation/i })).not.toBeInTheDocument()
  })

  it('requires sign-in for an unauthenticated user and preserves an internal admin destination', () => {
    renderAdmin('/admin/events', { authStatus: 'signed-out' })
    expect(screen.getByText(/sign in to access the admin workspace/i)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login?returnTo=%2Fadmin%2Fevents')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it.each(['/admin/events/new', '/admin/events/some-id/edit'])('guards the management route %s', (path) => {
    const { unmount } = render(<MemoryRouter initialEntries={[path]}><App authStatus="signed-out" /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Sign in required' })).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', `/login?returnTo=${encodeURIComponent(path)}`)
    expect(screen.queryByRole('heading', { name: /create event|edit event/i })).not.toBeInTheDocument()
    unmount()
    render(<MemoryRouter initialEntries={[path]}><App authStatus="authenticated" userRole="customer" /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('denies authenticated non-admin users without rendering management content', async () => {
    const user = renderAdmin('/admin/events', { authStatus: 'authenticated', userRole: 'customer' })
    expect(screen.getByRole('heading', { name: /access denied/i })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: /administrator navigation/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /return to home/i }))
    expect(screen.getByRole('heading', { name: /your next experience awaits/i })).toBeInTheDocument()
  })

  it('permits a supplied administrator and navigates between the two admin routes', async () => {
    const user = renderAdmin('/admin', { authStatus: 'authenticated', userRole: 'admin' })
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: /administrator navigation/i })
    expect(within(nav).getByRole('link', { name: /dashboard/i })).toHaveAttribute('aria-current', 'page')
    await user.click(within(nav).getByRole('link', { name: /manage events/i }))
    expect(screen.getByRole('heading', { name: 'Manage Events' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: /administrator navigation/i })).getByRole('link', { name: /manage events/i })).toHaveAttribute('aria-current', 'page')
  })

  it('returns from the admin workspace to the customer homepage', async () => {
    const user = renderAdmin('/admin', { authStatus: 'authenticated', userRole: 'admin' })
    await user.click(screen.getByRole('link', { name: /return to customer website/i }))
    expect(screen.getByRole('heading', { name: /your next experience awaits/i })).toBeInTheDocument()
  })

  it('opens and closes administrator navigation with the mobile toggle', async () => {
    const user = renderAdmin('/admin', { authStatus: 'authenticated', userRole: 'admin' })
    const toggle = screen.getByRole('button', { name: /admin navigation/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})
