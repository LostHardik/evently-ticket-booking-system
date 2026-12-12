import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { validateLogin } from './validation'

export interface LoginCredentials {
  email: string
  password: string
}

interface LoginFormProps {
  onSubmit: (credentials: LoginCredentials) => void | Promise<void>
  isSubmitting?: boolean
  error?: string | null
}

export default function LoginForm({ onSubmit, isSubmitting = false, error }: LoginFormProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    const nextErrors = validateLogin({ email, password })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) {
      void onSubmit({ email: email.trim(), password })
    }
  }

  return <form className="auth-form" onSubmit={handleSubmit} noValidate>
    {error && <div className="form-alert" role="alert">{error}</div>}
    <div className="field-group">
      <label htmlFor="login-email">Email address</label>
      <input id="login-email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: undefined })) }} placeholder="Enter your email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'login-email-error' : undefined} />
      {errors.email && <p className="field-error" id="login-email-error">{errors.email}</p>}
    </div>
    <div className="field-group">
      <label htmlFor="login-password">Password</label>
      <div className="password-wrap">
        <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined })) }} placeholder="Enter your password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'login-password-error' : undefined} />
        <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button>
      </div>
      {errors.password && <p className="field-error" id="login-password-error">{errors.password}</p>}
    </div>
    <button className="submit-button" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
    <p className="auth-switch">New to Evently? <Link to="/register">Create an account</Link></p>
  </form>
}
