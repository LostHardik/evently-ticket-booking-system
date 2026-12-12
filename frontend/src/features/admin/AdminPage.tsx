import AdminLayout from './AdminLayout'

interface AdminPageProps {
  title: 'Dashboard' | 'Manage Events'
  adminDisplayName?: string
}

export default function AdminPage({ title, adminDisplayName }: AdminPageProps) {
  return <AdminLayout title={title} adminDisplayName={adminDisplayName}>
    <h1>{title}</h1>
    <p>Administrator event service is not connected yet.</p>
  </AdminLayout>
}
