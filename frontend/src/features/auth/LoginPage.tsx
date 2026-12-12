import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../../api'
import { useAuth } from './AuthContext'
import AuthLayout from './AuthLayout'
import LoginForm from './LoginForm'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  async function handleSubmit({ email, password }: { email: string, password: string }) {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await login(email, password)
      const destination = params.get('returnTo')
      navigate(destination?.startsWith('/') && !destination.startsWith('//') && !destination.includes('\\') ? destination : '/', { replace: true })
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Sign in failed. Please try again.')
    } finally { setPending(false) }
  }

  return <AuthLayout><div className="form-heading"><span className="form-eyebrow">WELCOME BACK</span><h2>Sign in to Evently</h2><p>Enter your details to continue your journey.</p></div><LoginForm onSubmit={handleSubmit} error={error} isSubmitting={pending} /></AuthLayout>
}
