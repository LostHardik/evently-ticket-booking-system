import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Event } from '../events/event.types'
import type { AddSeats } from './admin.types'

const event: Event = { id: 'event-17', name: 'Jazz Night', eventCode: 'JAZZ-1', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00Z', ticketPrice: 250, availableSeats: 12 }

function renderSeats(onAddSeats: AddSeats | null = vi.fn()) {
  render(<MemoryRouter initialEntries={['/admin/events']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'ready', events: [event], complete: true }} onAddSeats={onAddSeats ?? undefined} /></MemoryRouter>)
  return userEvent.setup()
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(screen.getByRole('row', { name: /Jazz Night/i })).getByRole('button', { name: 'Add seats' }))
  return screen.getByRole('dialog', { name: 'Add seats' })
}

describe('administrator seat addition', () => {
  it('shows the selected event, current seats and a changing estimate', async () => {
    const user = renderSeats()
    const dialog = await openDialog(user)
    expect(dialog).toHaveTextContent('Jazz Night')
    expect(dialog).toHaveTextContent('JAZZ-1')
    expect(dialog).toHaveTextContent('12 seats')
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Additional seats' }), { target: { value: '3' } })
    expect(dialog).toHaveTextContent('15 seats')
  })

  it.each(['', '0', '-1', '1.5', '9007199254740992'])('rejects invalid additional quantity %s', async (quantity) => {
    const onAddSeats = vi.fn()
    const user = renderSeats(onAddSeats)
    const dialog = await openDialog(user)
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Additional seats' }), { target: { value: quantity } })
    await user.click(within(dialog).getByRole('button', { name: 'Confirm add seats' }))
    expect(within(dialog).getByText(/positive whole number/i)).toBeInTheDocument()
    expect(onAddSeats).not.toHaveBeenCalled()
  })

  it('sends only additional seats and uses the returned inventory after success', async () => {
    let resolve!: (value: { ok: true, event: Event }) => void
    const onAddSeats = vi.fn().mockImplementation(() => new Promise(result => { resolve = result }))
    const user = renderSeats(onAddSeats)
    const dialog = await openDialog(user)
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Additional seats' }), { target: { value: '3' } })
    await user.click(within(dialog).getByRole('button', { name: 'Confirm add seats' }))
    expect(onAddSeats).toHaveBeenCalledExactlyOnceWith('event-17', { seats: 3 })
    expect(screen.getByRole('row', { name: /Jazz Night/i })).toHaveTextContent('12')
    expect(within(dialog).getByRole('button', { name: /adding/i })).toBeDisabled()
    resolve({ ok: true, event: { ...event, availableSeats: 14 } })
    expect(await screen.findByRole('status')).toHaveTextContent(/seats added/i)
    expect(screen.getByRole('row', { name: /Jazz Night/i })).toHaveTextContent('14')
  })

  it('preserves inventory and input after failure', async () => {
    const onAddSeats = vi.fn().mockResolvedValue({ ok: false, reason: 'REQUEST_FAILED', message: 'Cannot add seats now.' })
    const user = renderSeats(onAddSeats)
    const dialog = await openDialog(user)
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Additional seats' }), { target: { value: '3' } })
    await user.click(within(dialog).getByRole('button', { name: 'Confirm add seats' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Cannot add seats now.')
    expect(screen.getByRole('row', { name: /Jazz Night/i })).toHaveTextContent('12')
    expect(within(dialog).getByRole('spinbutton', { name: 'Additional seats' })).toHaveValue(3)
  })

  it('shows an unavailable service without adding seats', async () => {
    const user = renderSeats(null)
    const dialog = await openDialog(user)
    expect(dialog).toHaveTextContent(/seat service is not connected/i)
    expect(within(dialog).getByRole('button', { name: 'Confirm add seats' })).toBeDisabled()
  })
})
