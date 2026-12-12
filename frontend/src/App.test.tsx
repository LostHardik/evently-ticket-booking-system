import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('authentication routes', () => {
  it('opens login from the root and navigates to registration and back', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /create an account/i }))
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /^sign in$/i }))
    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
  })

  it('explains that login is not connected after valid credentials', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)

    await user.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(screen.getByRole('alert')).toHaveTextContent('Authentication service is not connected yet.')
    expect(screen.getByRole('heading', { name: /sign in to evently/i })).toBeInTheDocument()
  })

  it('explains that registration is not connected after valid details', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/register']}><App /></MemoryRouter>)

    await user.type(screen.getByRole('textbox', { name: /full name/i }), 'Alex Rivera')
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'alex@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/^confirm password$/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^create account$/i }))

    expect(screen.getByRole('alert')).toHaveTextContent('Authentication service is not connected yet.')
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument()
  })
})
