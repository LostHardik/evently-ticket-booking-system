import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { validateRegistration } from './validation'

export interface RegistrationDetails {
  name: string
  email: string
  password: string
}

interface RegisterFormProps {
  onSubmit: (details: RegistrationDetails) => void | Promise<void>
  isSubmitting?: boolean
  error?: string | null
}

export default function RegisterForm({ onSubmit, isSubmitting = false, error }: RegisterFormProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; confirmPassword?: string }>({})

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    const nextErrors = validateRegistration({ name, email, password, confirmPassword })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) {
      void onSubmit({ name: name.trim(), email: email.trim(), password })
    }
  }

  return <form className="auth-form" onSubmit={handleSubmit} noValidate>
    {error && <div className="form-alert" role="alert">{error}</div>}
    <div className="field-group">
      <label htmlFor="register-name">Full name</label>
      <input id="register-name" name="name" type="text" autoComplete="name" value={name} onChange={(event) => { setName(event.target.value); setErrors((current) => ({ ...current, name: undefined })) }} placeholder="Enter your full name" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'register-name-error' : undefined} />
      {errors.name && <p className="field-error" id="register-name-error">{errors.name}</p>}
    </div>
    <div className="field-group">
      <label htmlFor="register-email">Email address</label>
      <input id="register-email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: undefined })) }} placeholder="Enter your email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'register-email-error' : undefined} />
      {errors.email && <p className="field-error" id="register-email-error">{errors.email}</p>}
    </div>
    <div className="field-group">
      <label htmlFor="register-password">Password</label>
      <div className="password-wrap">
        <input id="register-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined, confirmPassword: undefined })) }} placeholder="At least eight characters" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'register-password-error' : undefined} />
        <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button>
      </div>
      {errors.password && <p className="field-error" id="register-password-error">{errors.password}</p>}
    </div>
    <div className="field-group">
      <label htmlFor="register-confirm-password">Confirm password</label>
      <div className="password-wrap">
        <input id="register-confirm-password" name="confirmPassword" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setErrors((current) => ({ ...current, confirmPassword: undefined })) }} placeholder="Re-enter your password" aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? 'register-confirm-password-error' : undefined} />
        <button className="password-toggle" type="button" aria-label={showConfirmation ? 'Hide confirm password' : 'Show confirm password'} onClick={() => setShowConfirmation((visible) => !visible)}>{showConfirmation ? 'Hide' : 'Show'}</button>
      </div>
      {errors.confirmPassword && <p className="field-error" id="register-confirm-password-error">{errors.confirmPassword}</p>}
    </div>
    <button className="submit-button" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account…' : 'Create account'}</button>
    <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
  </form>
}
