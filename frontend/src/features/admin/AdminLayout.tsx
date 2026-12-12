import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

interface AdminLayoutProps {
  title: string
  children: ReactNode
  adminDisplayName?: string
  preview?: boolean
}

export default function AdminLayout({ title, children, adminDisplayName, preview = false }: AdminLayoutProps) {
  const [navigationOpen, setNavigationOpen] = useState(false)
  return <div className="admin-shell">
    <aside className={`admin-sidebar ${navigationOpen ? 'admin-sidebar-open' : ''}`}>
      <Link className="wordmark" to="/" aria-label="Evently home"><span className="wordmark-mark" aria-hidden="true">e</span> Evently<span className="wordmark-dot">.</span></Link>
      <p className="admin-workspace-label">{preview ? 'Admin Preview' : 'Admin Workspace'}</p>
      <nav id="admin-navigation" aria-label="Administrator navigation">
        <NavLink to={preview ? '/admin-preview' : '/admin'} end onClick={() => setNavigationOpen(false)}>Dashboard</NavLink>
        <NavLink to={preview ? '/admin-preview/events' : '/admin/events'} onClick={() => setNavigationOpen(false)}>Manage Events</NavLink>
      </nav>
      <Link className="admin-return" to="/">Return to customer website</Link>
    </aside>
    <div className="admin-main-column">
      <header className="admin-header">
        <button className="admin-menu-toggle" type="button" aria-label="Admin navigation" aria-controls="admin-navigation" aria-expanded={navigationOpen} onClick={() => setNavigationOpen(open => !open)}>☰</button>
        <span className="admin-header-title">{title}</span>
        {adminDisplayName && <span className="admin-identity">{adminDisplayName}</span>}
      </header>
      <main className="admin-main">{preview && <p className="admin-preview-notice">Preview only. Admin authentication and event data are not connected yet.</p>}{children}</main>
    </div>
  </div>
}
