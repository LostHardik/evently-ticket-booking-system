import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../../api'
import type { RegistrationDetails } from './RegisterForm'
import AuthLayout from './AuthLayout'
import RegisterForm from './RegisterForm'

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(details: RegistrationDetails) {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await apiRequest('/api/auth/register', { method: 'POST', body: details })
      navigate('/login', { replace: true })
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Registration failed. Please try again.')
    } finally { setPending(false) }
  }

  return <AuthLayout><div className="form-heading"><span className="form-eyebrow">JOIN EVENTLY</span><h2>Create your account</h2><p>Registration creates a customer account. Administrator accounts are set up separately.</p></div><RegisterForm onSubmit={handleSubmit} error={error} isSubmitting={pending} /></AuthLayout>
}
