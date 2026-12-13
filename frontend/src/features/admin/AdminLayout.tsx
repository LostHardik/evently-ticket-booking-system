import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

interface AdminLayoutProps {
  title: string
  children: ReactNode
  adminDisplayName?: string
}

export default function AdminLayout({ title, children, adminDisplayName }: AdminLayoutProps) {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const dashboard = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (navigationOpen) dashboard.current?.focus()
  }, [navigationOpen])

  return <div className="admin-shell">
    <aside className={`admin-sidebar ${navigationOpen ? 'admin-sidebar-open' : ''}`}
      onKeyDown={event => {
        if (navigationOpen && event.key === 'Escape') {
          setNavigationOpen(false)
          toggle.current?.focus()
        }
      }}
      onBlur={event => {
        if (event.relatedTarget !== toggle.current && !event.currentTarget.contains(event.relatedTarget)) setNavigationOpen(false)
      }}>
      <Link className="wordmark" to="/" aria-label="Evently home"><span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span></Link>
      <p className="admin-workspace-label">Admin Workspace</p>
      <nav id="admin-navigation" aria-label="Administrator navigation">
        <NavLink ref={dashboard} to="/admin" end onClick={() => setNavigationOpen(false)}>Dashboard</NavLink>
        <NavLink to="/admin/events" onClick={() => setNavigationOpen(false)}>Manage Events</NavLink>
      </nav>
      <Link className="admin-return" to="/">Return to customer website</Link>
    </aside>
    <div className="admin-main-column">
      <header className="admin-header">
        <button ref={toggle} className="admin-menu-toggle" type="button" aria-label="Admin navigation" aria-controls="admin-navigation" aria-expanded={navigationOpen} onClick={() => setNavigationOpen(open => !open)}>☰</button>
        <span className="admin-header-title">{title}</span>
        {adminDisplayName && <span className="admin-identity">{adminDisplayName}</span>}
      </header>
      <main className="admin-main">{children}</main>
    </div>
  </div>
}
