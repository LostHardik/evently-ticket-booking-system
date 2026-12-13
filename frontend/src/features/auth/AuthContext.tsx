import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiRequest } from '../../api'

interface User { id: string, name: string, email: string, role: 'USER' | 'ADMIN' }
interface Session { user: User, token: string, demo: boolean }
interface AuthValue {
  session: Session | null
  login: (email: string, password: string) => Promise<void>
  loginDemo: (role: User['role']) => Promise<void>
  logout: () => void
  request: <T,>(path: string, options?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown, signal?: AbortSignal }) => Promise<T>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  async function signIn(body: { email: string, password: string } | { role: User['role'] }) {
    const demo = 'role' in body
    const path = demo ? '/demo/api/auth/login' : '/api/auth/login'
    const result = await apiRequest<{ user: User, accessToken: string }>(path, { method: 'POST', body })
    setSession({ user: result.user, token: result.accessToken, demo })
  }
  const login = (email: string, password: string) => signIn({ email, password })
  const loginDemo = (role: User['role']) => signIn({ role })
  const logout = useCallback(() => setSession(null), [])
  useEffect(() => {
    if (!session) return
    try {
      const expiry = JSON.parse(atob(session.token.split('.')[1])) as { exp?: number }
      if (typeof expiry.exp !== 'number') return
      const delay = expiry.exp * 1000 - Date.now()
      const timeout = window.setTimeout(logout, Math.min(delay, 2_147_483_647))
      return () => window.clearTimeout(timeout)
    } catch { /* The backend validates tokens on every protected request. */ }
  }, [session, logout])
  const request = useCallback(<T,>(path: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown, signal?: AbortSignal } = {}) =>
    apiRequest<T>(session?.demo ? '/demo' + path : path, { ...options, token: session?.token, onUnauthorized: logout }), [session, logout])
  return <AuthContext.Provider value={{ session, login, loginDemo, logout, request }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is missing.')
  return context
}

export function useOptionalAuth() { return useContext(AuthContext) }
