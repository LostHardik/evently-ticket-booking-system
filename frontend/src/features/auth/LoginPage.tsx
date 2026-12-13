import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../../api'
import { useAuth } from './AuthContext'
import AuthLayout from './AuthLayout'
import LoginForm from './LoginForm'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'login' | 'USER' | 'ADMIN' | null>(null)
  const { login, loginDemo } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  async function handleSubmit(input: { email: string, password: string } | 'USER' | 'ADMIN') {
    if (pending) return
    setPending(typeof input === 'string' ? input : 'login')
    setError(null)
    try {
      if (typeof input === 'string') {
        await loginDemo(input)
        navigate(input === 'ADMIN' ? '/admin' : '/', { replace: true })
        return
      }
      await login(input.email, input.password)
      const destination = params.get('returnTo')
      navigate(destination?.startsWith('/') && !destination.startsWith('//') && !destination.includes('\\') ? destination : '/', { replace: true })
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Sign in failed. Please try again.')
    } finally { setPending(null) }
  }

  return <AuthLayout>
    <div className="form-heading">
      <span className="form-eyebrow">WELCOME BACK</span>
      <h2>Sign in to Evently</h2>
      <p>Enter your details to continue your journey.</p>
    </div>
    <LoginForm onSubmit={handleSubmit} error={error} isSubmitting={pending === 'login'} disabled={!!pending} />
    {import.meta.env.VITE_ENABLE_DEMO === 'true' && <section className="demo-access" aria-labelledby="demo-heading">
      <h3 id="demo-heading">Try Evently</h3>
      <div className="demo-actions">
        <button type="button" disabled={!!pending} onClick={() => handleSubmit('USER')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg>
          {pending === 'USER' ? 'Opening…' : 'Demo User'}
        </button>
        <button type="button" disabled={!!pending} onClick={() => handleSubmit('ADMIN')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5Z"/><path d="m9 12 2 2 4-5"/></svg>
          {pending === 'ADMIN' ? 'Opening…' : 'Demo Admin'}
        </button>
      </div>
      <p>No password needed. Demo events and bookings are shared.</p>
    </section>}
  </AuthLayout>
}
