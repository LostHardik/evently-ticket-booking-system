import type { LoginCredentials } from './LoginForm'
import type { RegistrationDetails } from './RegisterForm'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateLogin(values: LoginCredentials) {
  const errors: { email?: string; password?: string } = {}
  const email = values.email.trim()
  if (!email) errors.email = 'Email is required.'
  else if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
  if (!values.password) errors.password = 'Password is required.'
  return errors
}

export function validateRegistration(values: RegistrationDetails & { confirmPassword: string }) {
  const errors: { name?: string; email?: string; password?: string; confirmPassword?: string } = {}
  if (!values.name.trim()) errors.name = 'Full name is required.'
  const email = values.email.trim()
  if (!email) errors.email = 'Email is required.'
  else if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
  if (!values.password) errors.password = 'Password is required.'
  else if (values.password.length < 8) errors.password = 'Password must contain at least eight characters.'
  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your password.'
  else if (values.password !== values.confirmPassword) errors.confirmPassword = 'Passwords must match.'
  return errors
}
