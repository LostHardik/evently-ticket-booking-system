import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useOptionalAuth } from '../auth/AuthContext'

interface CustomerLayoutProps {
  children: ReactNode
  search?: string
  onSearchChange?: (value: string) => void
}

export default function CustomerLayout({ children, search, onSearchChange }: CustomerLayoutProps) {
  const { pathname } = useLocation()
  const auth = useOptionalAuth()
  return <div className="customer-page">
    <header className="customer-header">
      <div className="customer-container header-inner">
        <Link className="wordmark" to="/" aria-label="Evently home">
          <span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span>
        </Link>
        <div className="header-search">
          <input type="search" aria-label="Search events" aria-describedby={onSearchChange ? undefined : 'search-home-only'} placeholder="Search events" value={search ?? ''} onChange={(event) => onSearchChange?.(event.target.value)} disabled={!onSearchChange} />
          {!onSearchChange && <span id="search-home-only">Search is available on the homepage.</span>}
        </div>
        <div className="header-actions">
          {auth?.session?.user.role === 'ADMIN' && <Link className="header-admin" to="/admin">Admin</Link>}
          {auth?.session ? <><span>{auth.session.user.name}</span><button type="button" onClick={auth.logout}>Log out</button></> : <Link className="header-sign-in" to="/login">Sign in</Link>}
        </div>
      </div>
    </header>

    <nav className="customer-nav" aria-label="Customer navigation">
      <div className="customer-container">
        {pathname === '/'
          ? <a href="#upcoming-events" aria-current="page">Explore Events</a>
          : <Link to="/#upcoming-events" aria-current={pathname.startsWith('/events/') ? 'location' : undefined}>Explore Events</Link>}
        <NavLink to="/my-bookings">My Bookings</NavLink>
      </div>
    </nav>

    <main id="main-content">{children}</main>

    <footer className="customer-footer">
      <div className="customer-container footer-inner">
        <strong>Evently<span aria-hidden="true">.</span></strong>
        <p>Discover experiences worth sharing.</p>
      </div>
    </footer>
  </div>
}
