import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => vi.unstubAllGlobals())

describe('authentication routes', () => {
  it('keeps login and registration reachable from each other', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /create an account/i }))
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^sign in$/i }))
    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
  })

  it('shows backend login errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' } }), { status: 401 })))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)

    await user.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
  })

  it('shows backend duplicate email errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'EMAIL_EXISTS', message: 'Email is already registered.' } }), { status: 409 })))
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>)

    await user.type(screen.getByRole('textbox', { name: /full name/i }), 'Alex Rivera')
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/^confirm password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^create account$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered.')
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument()
  })
})
