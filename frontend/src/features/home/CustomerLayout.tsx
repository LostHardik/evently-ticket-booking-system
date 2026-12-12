import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

interface CustomerLayoutProps {
  children: ReactNode
  search?: string
  onSearchChange?: (value: string) => void
}

export default function CustomerLayout({ children, search, onSearchChange }: CustomerLayoutProps) {
  const { pathname } = useLocation()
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
          <Link className="header-admin" to="/admin-preview">Admin</Link>
          <Link className="header-sign-in" to="/login">Sign in</Link>
        </div>
      </div>
    </header>

    <nav className="customer-nav" aria-label="Customer navigation">
      <div className="customer-container">
        <a href={pathname === '/' ? '#upcoming-events' : '/#upcoming-events'}>Explore Events</a>
        <Link to="/my-bookings">My Bookings</Link>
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
