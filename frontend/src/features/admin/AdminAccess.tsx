import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { AuthStatus } from '../bookings/booking.types'
import type { UserRole } from '../auth/auth.types'

interface AdminAccessProps {
  authStatus?: AuthStatus
  userRole?: UserRole
  children: ReactNode
}

export default function AdminAccess({ authStatus = 'unavailable', userRole, children }: AdminAccessProps) {
  const { pathname } = useLocation()
  if (authStatus === 'unavailable') return <main className="admin-access"><h1>Admin workspace unavailable</h1><p>Authentication is not connected yet.</p><Link to="/">Return to home</Link></main>
  const returnTo = pathname === '/admin/events' || pathname === '/admin/events/new' || /^\/admin\/events\/[^/]+\/edit$/.test(pathname) ? pathname : '/admin'
  if (authStatus === 'signed-out') return <main className="admin-access"><h1>Sign in required</h1><p>Sign in to access the admin workspace.</p><Link to={`/login?returnTo=${encodeURIComponent(returnTo)}`}>Sign in</Link></main>
  if (userRole !== 'admin') return <main className="admin-access"><h1>Access denied</h1><p>Administrator access is required.</p><Link to="/">Return to home</Link></main>
  return <>{children}</>
}
