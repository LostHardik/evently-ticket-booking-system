import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Event } from '../events/event.types'
import type { DeleteEvent } from './admin.types'

const event: Event = { id: 'event-17', name: 'Jazz Night', eventCode: 'JAZZ-1', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250, availableSeats: 12 }
const other: Event = { ...event, id: 'other', name: 'Other Night', eventCode: 'OTHER' }

function renderDelete(onDeleteEvent: DeleteEvent | null = vi.fn()) {
  render(<MemoryRouter initialEntries={['/admin/events']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'ready', events: [event, other], complete: true }} onDeleteEvent={onDeleteEvent ?? undefined} /></MemoryRouter>)
  return userEvent.setup()
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(screen.getByRole('row', { name: /Jazz Night/i })).getByRole('button', { name: 'Delete event' }))
  return screen.getByRole('dialog', { name: 'Delete event?' })
}

describe('administrator event deletion', () => {
  it('shows selected event details and closes without deleting when kept', async () => {
    const onDeleteEvent = vi.fn()
    const user = renderDelete(onDeleteEvent)
    const dialog = await openDialog(user)
    expect(dialog).toHaveTextContent('Jazz Night')
    expect(dialog).toHaveTextContent('JAZZ-1')
    expect(dialog).toHaveTextContent(/bookings remain in customers' history/i)
    await user.click(within(dialog).getByRole('button', { name: 'Keep event' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onDeleteEvent).not.toHaveBeenCalled()
  })

  it('submits the selected ID, waits for success, then removes only the confirmed event', async () => {
    let resolve!: (value: { ok: true, eventId: string }) => void
    const onDeleteEvent = vi.fn().mockImplementation(() => new Promise(result => { resolve = result }))
    const user = renderDelete(onDeleteEvent)
    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Confirm deletion' }))
    expect(onDeleteEvent).toHaveBeenCalledExactlyOnceWith('event-17')
    expect(screen.getByRole('row', { name: /Jazz Night/i })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /deleting/i })).toBeDisabled()
    resolve({ ok: true, eventId: 'event-17' })
    expect(await screen.findByRole('status')).toHaveTextContent(/deleted/i)
    expect(screen.queryByRole('row', { name: /Jazz Night/i })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Other Night/i })).toBeInTheDocument()
  })

  it('preserves the event and shows a service failure with retry available', async () => {
    const onDeleteEvent = vi.fn().mockResolvedValue({ ok: false, reason: 'HAS_BOOKINGS', message: 'Event has existing bookings.' })
    const user = renderDelete(onDeleteEvent)
    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Confirm deletion' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Event has existing bookings.')
    expect(screen.getByRole('row', { name: /Jazz Night/i })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Confirm deletion' })).toBeEnabled()
  })

  it('explains unavailable deletion service without fake success', async () => {
    const user = renderDelete(null)
    const dialog = await openDialog(user)
    expect(dialog).toHaveTextContent(/deletion service is not connected/i)
    expect(within(dialog).getByRole('button', { name: 'Confirm deletion' })).toBeDisabled()
  })
})
