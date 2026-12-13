import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Event } from '../events/event.types'
import type { UpdateEvent } from './admin.types'

const event: Event = { id: 'event-17', name: 'Jazz Night', eventCode: 'JAZZ-1', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250.5, availableSeats: 12, coverImage: '/events/jazz.webp' }

function renderEdit(path = '/admin/events', onUpdateEvent: UpdateEvent | null = vi.fn(), state: 'ready' | 'loading' | 'error' = 'ready') {
  const adminEventState = state === 'ready' ? { status: 'ready' as const, events: [event], complete: true } : state === 'loading' ? { status: 'loading' as const } : { status: 'error' as const, message: 'Cannot load events' }
  render(<MemoryRouter initialEntries={[path]}><App authStatus="authenticated" userRole="admin" adminEventState={adminEventState} onUpdateEvent={onUpdateEvent ?? undefined} /></MemoryRouter>)
  return userEvent.setup()
}

describe('administrator event editing', () => {
  it('previews an existing cover and sends an explicit removal', async () => {
    const update = vi.fn().mockResolvedValue({ ok: true, event })
    const user = renderEdit('/admin/events/event-17/edit', update)
    expect(screen.getByAltText('Event cover preview')).toHaveAttribute('src', event.coverImage)
    await user.click(screen.getByRole('button', { name: 'Remove image' }))
    expect(screen.queryByAltText('Event cover preview')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(update).toHaveBeenCalledWith(event.id, expect.objectContaining({ coverImage: null }))
  })

  it('opens the selected ID and prepopulates fields without inventory editing', async () => {
    const user = renderEdit()
    await user.click(within(screen.getByRole('row', { name: /Jazz Night/i })).getByRole('link', { name: 'Edit event' }))
    expect(screen.getByRole('heading', { name: 'Edit event' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Event name' })).toHaveValue('Jazz Night')
    expect(screen.getByRole('textbox', { name: 'Event code' })).toHaveValue('JAZZ-1')
    expect(screen.getByLabelText('Event date')).toHaveValue('2028-06-02')
    expect(screen.queryByRole('spinbutton', { name: 'Initial available seats' })).not.toBeInTheDocument()
  })

  it('sends the actual ID and unchanged code without overwriting seats; uses returned values', async () => {
    const onUpdateEvent = vi.fn().mockResolvedValue({ ok: true, event: { ...event, name: 'Updated Jazz', availableSeats: 7 } })
    const user = renderEdit('/admin/events/event-17/edit', onUpdateEvent)
    await user.clear(screen.getByRole('textbox', { name: 'Event name' }))
    await user.type(screen.getByRole('textbox', { name: 'Event name' }), ' Updated Jazz ')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(onUpdateEvent).toHaveBeenCalledWith('event-17', { name: 'Updated Jazz', eventCode: 'JAZZ-1', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00.000Z', ticketPrice: 250.5 })
    expect(await screen.findByRole('row', { name: /Updated Jazz/i })).toHaveTextContent('7')
  })

  it('shows not found, loading, and retrieval errors on direct navigation', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/admin/events/missing/edit']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'ready', events: [event], complete: true }} /></MemoryRouter>)
    expect(screen.getByText(/event not found/i)).toBeInTheDocument()
    unmount()
    const view = render(<MemoryRouter initialEntries={['/admin/events/event-17/edit']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'loading' }} /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    view.unmount()
    renderEdit('/admin/events/event-17/edit', null, 'error')
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot load events')
  })

  it('preserves values on a duplicate-code failure', async () => {
    const onUpdateEvent = vi.fn().mockResolvedValue({ ok: false, reason: 'DUPLICATE_CODE', message: 'Code already exists' })
    const user = renderEdit('/admin/events/event-17/edit', onUpdateEvent)
    await user.clear(screen.getByRole('textbox', { name: 'Event code' }))
    await user.type(screen.getByRole('textbox', { name: 'Event code' }), 'OTHER')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Code already exists')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Event code' })).toHaveValue('OTHER')
  })

  it('retains the form and original listing after a failed update', async () => {
    const onUpdateEvent = vi.fn().mockResolvedValue({ ok: false, reason: 'REQUEST_FAILED', message: 'Update failed.' })
    const user = renderEdit('/admin/events/event-17/edit', onUpdateEvent)
    await user.clear(screen.getByRole('textbox', { name: 'Event name' }))
    await user.type(screen.getByRole('textbox', { name: 'Event name' }), 'Edited name')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Update failed.')
    expect(screen.getByRole('textbox', { name: 'Event name' })).toHaveValue('Edited name')
  })
})
