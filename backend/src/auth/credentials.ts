export interface RegistrationDetails {
  name: string
  email: string
  password: string
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function registrationDetails(value: unknown): RegistrationDetails | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || 'role' in value) return null
  const { name, email, password } = value as Record<string, unknown>
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') return null
  const normalizedName = name.trim()
  const normalizedEmail = email.trim().toLowerCase()
  if (!normalizedName || !emailPattern.test(normalizedEmail)
    || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return null
  return { name: normalizedName, email: normalizedEmail, password }
}

export function loginDetails(value: unknown): Pick<RegistrationDetails, 'email' | 'password'> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { email, password } = value as Record<string, unknown>
  if (typeof email !== 'string' || typeof password !== 'string') return null
  const normalizedEmail = email.trim().toLowerCase()
  if (!emailPattern.test(normalizedEmail) || !password) return null
  return { email: normalizedEmail, password }
}
