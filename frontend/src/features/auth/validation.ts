import type { LoginCredentials } from './LoginForm'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateLogin(values: LoginCredentials) {
  const errors: { email?: string; password?: string } = {}
  const email = values.email.trim()
  if (!email) errors.email = 'Email is required.'
  else if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
  if (!values.password) errors.password = 'Password is required.'
  return errors
}
