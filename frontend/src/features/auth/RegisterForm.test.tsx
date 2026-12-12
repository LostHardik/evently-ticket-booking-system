import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import RegisterForm from './RegisterForm'

function renderRegistration(overrides: Partial<React.ComponentProps<typeof RegisterForm>> = {}) {
  const onSubmit = vi.fn()
  render(<MemoryRouter><RegisterForm onSubmit={onSubmit} {...overrides} /></MemoryRouter>)
  return { onSubmit, user: userEvent.setup() }
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: /full name/i }), '  Alex Rivera  ')
  await user.type(screen.getByRole('textbox', { name: /email/i }), '  alex@example.com  ')
  await user.type(screen.getByLabelText(/^password$/i), ' password123 ')
  await user.type(screen.getByLabelText(/^confirm password$/i), ' password123 ')
}

describe('RegisterForm', () => {
  it('renders only the required labelled account fields', () => {
    renderRegistration()
    expect(screen.getByRole('textbox', { name: /full name/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText(/^confirm password$/i)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument()
  })

  it('shows field errors after an empty submission', async () => {
    const { user } = renderRegistration()
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/full name is required/i)).toBeInTheDocument()
    expect(screen.getByText(/email is required/i)).toBeInTheDocument()
    expect(screen.getByText(/^password is required/i)).toBeInTheDocument()
    expect(screen.getByText(/confirm your password/i)).toBeInTheDocument()
  })

  it('rejects a name containing only whitespace', async () => {
    const { user, onSubmit } = renderRegistration()
    await user.type(screen.getByRole('textbox', { name: /full name/i }), '   ')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/full name is required/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects an invalid email address', async () => {
    const { user, onSubmit } = renderRegistration()
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'invalid-email')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/enter a valid email/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('requires a password of at least eight characters', async () => {
    const { user, onSubmit } = renderRegistration()
    await user.type(screen.getByLabelText(/^password$/i), 'short')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/at least eight characters/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects mismatched passwords', async () => {
    const { user, onSubmit } = renderRegistration()
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/^confirm password$/i), 'different123')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/passwords must match/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('toggles password and confirmation visibility without submitting', async () => {
    const { user, onSubmit } = renderRegistration()
    const password = screen.getByLabelText(/^password$/i)
    const confirmation = screen.getByLabelText(/^confirm password$/i)
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    await user.click(screen.getByRole('button', { name: 'Show confirm password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(confirmation).toHaveAttribute('type', 'text')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits trimmed name and email with the original password only', async () => {
    const { user, onSubmit } = renderRegistration()
    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Alex Rivera', email: 'alex@example.com', password: ' password123 ' })
  })

  it('does not submit an invalid form', async () => {
    const { user, onSubmit } = renderRegistration()
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('links to login', () => {
    renderRegistration()
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
  })

  it('disables submission while loading', async () => {
    const { user, onSubmit } = renderRegistration({ isSubmitting: true })
    const submit = screen.getByRole('button', { name: /creating account/i })
    expect(submit).toBeDisabled()
    await user.click(submit)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not expose administrator role selection', () => {
    renderRegistration()
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/admin/i)).not.toBeInTheDocument()
  })

  it('shows a supplied registration error', () => {
    renderRegistration({ error: 'Registration is unavailable.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Registration is unavailable.')
  })
})
