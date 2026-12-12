import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <div className="customer-page">
    <header className="customer-header">
      <div className="customer-container header-inner">
        <Link className="wordmark" to="/" aria-label="Evently home">
          <span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span>
        </Link>
        <div className="header-search">
          <input type="search" aria-label="Search events" aria-describedby="search-unavailable" placeholder="Search events" disabled />
          <span id="search-unavailable">Search is coming soon</span>
        </div>
        <Link className="header-sign-in" to="/login">Sign in</Link>
      </div>
    </header>

    <nav className="customer-nav" aria-label="Customer navigation">
      <div className="customer-container">
        <a href="#upcoming-events">Explore Events</a>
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
