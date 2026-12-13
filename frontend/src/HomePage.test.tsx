import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'

function renderAt(path = '/') {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  return userEvent.setup()
}

describe('customer homepage', () => {
  it('marks only the current customer navigation link as active', async () => {
    const user = renderAt()
    const nav = () => within(screen.getByRole('navigation', { name: 'Customer navigation' }))
    expect(nav().getByRole('link', { current: 'page' })).toHaveTextContent('Explore Events')
    await user.click(nav().getByRole('link', { name: 'My Bookings' }))
    expect(nav().getByRole('link', { current: 'page' })).toHaveTextContent('My Bookings')
  })

  it('renders the homepage at the root route with Evently branding', () => {
    renderAt()
    expect(screen.getByRole('heading', { name: /your next experience awaits/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /evently home/i })).toHaveAttribute('href', '/')
  })

  it('opens the homepage when the authentication wordmark is clicked', async () => {
    const user = renderAt('/login')
    await user.click(screen.getAllByRole('link', { name: /evently/i })[0])
    expect(screen.getByRole('heading', { name: /your next experience awaits/i })).toBeInTheDocument()
  })

  it('navigates from the homepage sign in action to the existing login page', async () => {
    const user = renderAt()
    await user.click(screen.getByRole('link', { name: /sign in/i }))
    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
  })

  it('hides administrator navigation for a signed-out visitor', () => {
    renderAt()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('labels the active event search', () => {
    renderAt()
    const search = screen.getByRole('searchbox', { name: /search events/i })
    expect(search).toBeEnabled()
  })

  it('offers Explore Events navigation and a hero action targeting the upcoming section', () => {
    renderAt()
    expect(screen.getByRole('navigation', { name: /customer navigation/i })).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: /explore events/i })
    expect(links).toHaveLength(2)
    links.forEach((link) => expect(link).toHaveAttribute('href', '#upcoming-events'))
    expect(document.getElementById('upcoming-events')).toBeInTheDocument()
  })

  it('shows an upcoming events heading and requests sign-in', () => {
    renderAt()
    expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument()
    expect(screen.getByText(/sign in to explore events/i)).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('includes a minimal footer without inactive policy or social links', () => {
    renderAt()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Evently')
    expect(screen.queryByRole('link', { name: /privacy|terms|instagram|facebook/i })).not.toBeInTheDocument()
  })
})
