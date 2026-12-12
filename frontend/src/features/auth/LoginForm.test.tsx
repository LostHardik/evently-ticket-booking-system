import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import LoginForm from './LoginForm'

function renderLogin(overrides: Partial<React.ComponentProps<typeof LoginForm>> = {}) {
  const onSubmit = vi.fn()
  render(<MemoryRouter><LoginForm onSubmit={onSubmit} {...overrides} /></MemoryRouter>)
  return { onSubmit, user: userEvent.setup() }
}

describe('LoginForm', () => {
  it('renders labelled email and password fields and a sign in button', () => {
    renderLogin()
    expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows field errors after an empty submission', async () => {
    const { user } = renderLogin()
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(screen.getByText(/email is required/i)).toBeInTheDocument()
    expect(screen.getByText(/password is required/i)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /email/i })).toHaveAttribute('aria-invalid', 'true')
  })

  it('rejects an invalid email address', async () => {
    const { user, onSubmit } = renderLogin()
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'not-an-email')
    await user.type(screen.getByLabelText(/^password$/i), 'secret password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(screen.getByText(/enter a valid email/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('toggles password visibility without submitting the form', async () => {
    const { user, onSubmit } = renderLogin()
    const password = screen.getByLabelText(/^password$/i)
    await user.type(password, 'secret password')
    await user.click(screen.getByRole('button', { name: /show password/i }))
    expect(password).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: /hide password/i }))
    expect(password).toHaveAttribute('type', 'password')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits a trimmed email and unchanged password', async () => {
    const { user, onSubmit } = renderLogin()
    await user.type(screen.getByRole('textbox', { name: /email/i }), '  person@example.com  ')
    await user.type(screen.getByLabelText(/^password$/i), ' secret password ')
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(onSubmit).toHaveBeenCalledWith({ email: 'person@example.com', password: ' secret password ' })
  })

  it('does not submit invalid credentials', async () => {
    const { user, onSubmit } = renderLogin()
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('links to registration', () => {
    renderLogin()
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register')
  })

  it('disables submission while loading', async () => {
    const { user, onSubmit } = renderLogin({ isSubmitting: true })
    const submit = screen.getByRole('button', { name: /signing in/i })
    expect(submit).toBeDisabled()
    await user.click(submit)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows a supplied authentication error', () => {
    renderLogin({ error: 'Incorrect email or password.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Incorrect email or password.')
  })
})
