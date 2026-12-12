import { useState } from 'react'
import AuthLayout from './AuthLayout'
import RegisterForm from './RegisterForm'

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null)

  function handleSubmit() {
    setError('Authentication service is not connected yet. Please try again when the backend is ready.')
  }

  return <AuthLayout><div className="form-heading"><span className="form-eyebrow">JOIN EVENTLY</span><h2>Create your account</h2><p>A few details and you’re ready for what’s next.</p></div><RegisterForm onSubmit={handleSubmit} error={error} /></AuthLayout>
}
