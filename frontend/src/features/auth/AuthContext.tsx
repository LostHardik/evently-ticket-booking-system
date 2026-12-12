import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { apiRequest } from '../../api'

interface User { id: string, name: string, email: string, role: 'USER' | 'ADMIN' }
interface Session { user: User, token: string }
interface AuthValue {
  session: Session | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  request: <T,>(path: string, options?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown, signal?: AbortSignal }) => Promise<T>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  async function login(email: string, password: string) {
    const result = await apiRequest<{ user: User, accessToken: string }>('/api/auth/login', { method: 'POST', body: { email, password } })
    setSession({ user: result.user, token: result.accessToken })
  }
  const logout = useCallback(() => setSession(null), [])
  const request = useCallback(<T,>(path: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown, signal?: AbortSignal } = {}) =>
    apiRequest<T>(path, { ...options, token: session?.token, onUnauthorized: logout }), [session?.token, logout])
  return <AuthContext.Provider value={{ session, login, logout, request }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is missing.')
  return context
}

export function useOptionalAuth() { return useContext(AuthContext) }
