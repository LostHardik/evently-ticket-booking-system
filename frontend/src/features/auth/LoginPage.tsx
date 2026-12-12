import { useState } from 'react'
import AuthLayout from './AuthLayout'
import LoginForm from './LoginForm'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)

  function handleSubmit() {
    setError('Authentication service is not connected yet. Please try again when the backend is ready.')
  }

  return <AuthLayout><div className="form-heading"><span className="form-eyebrow">WELCOME BACK</span><h2>Sign in to Evently</h2><p>Enter your details to continue your journey.</p></div><LoginForm onSubmit={handleSubmit} error={error} /></AuthLayout>
}
