import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { CreateEvent } from './admin.types'

function renderCreate(onCreateEvent: CreateEvent | null = vi.fn()) {
  render(<MemoryRouter initialEntries={['/admin/events']}><App authStatus="authenticated" userRole="admin" adminEventState={{ status: 'ready', events: [], complete: true }} onCreateEvent={onCreateEvent ?? undefined} /></MemoryRouter>)
  return userEvent.setup()
}

function fillForm() {
  fireEvent.change(screen.getByRole('textbox', { name: 'Event name' }), { target: { value: '  Jazz Night  ' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Event code' }), { target: { value: '  JAZZ-1  ' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Category' }), { target: { value: ' Music ' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Venue' }), { target: { value: ' Main Hall ' } })
  fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2028-06-02' } })
  fireEvent.change(screen.getByLabelText('Event time'), { target: { value: '18:30' } })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Ticket price (INR)' }), { target: { value: '0' } })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Initial available seats' }), { target: { value: '0' } })
}

describe('administrator event creation', () => {
  it('previews the processed file and saves it with the event', async () => {
    const create = vi.fn().mockResolvedValue({ ok: true, event: { id: 'uploaded' } })
    const user = renderCreate(create)
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    fillForm()
    const coverImage = 'data:image/webp;base64,AAAA'
    const bitmap = { width: 1600, height: 900, close: vi.fn() }
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(coverImage)
    try {
      await user.upload(screen.getByLabelText(/event image/i), new File(['photo'], 'show.jpg', { type: 'image/jpeg' }))
      expect(await screen.findByAltText('Event cover preview')).toHaveAttribute('src', coverImage)
      await user.click(screen.getByRole('button', { name: 'Create event' }))
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ coverImage }))
      expect(bitmap.close).toHaveBeenCalled()
    } finally {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  })

  it('explains oversized files and lets the admin continue without a cover', async () => {
    const user = renderCreate()
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText(/event image/i), file)
    expect(await screen.findByRole('alert')).toHaveTextContent(/5 MB/)
    expect(screen.queryByAltText('Event cover preview')).toBeNull()
    expect(screen.getByRole('button', { name: 'Create event' })).toBeEnabled()
  })

  it('navigates to a required-field form and rejects empty values', async () => {
    const user = renderCreate()
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    expect(screen.getByRole('heading', { name: 'Create event' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(screen.getAllByText('Required')).toHaveLength(8)
  })

  it('rejects whitespace, invalid date, price and seat values', async () => {
    const user = renderCreate()
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    fillForm()
    await user.clear(screen.getByRole('textbox', { name: 'Event name' }))
    await user.type(screen.getByRole('textbox', { name: 'Event name' }), '   ')
    await user.clear(screen.getByRole('spinbutton', { name: 'Ticket price (INR)' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Ticket price (INR)' }), '-1')
    await user.clear(screen.getByRole('spinbutton', { name: 'Initial available seats' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Initial available seats' }), '1.5')
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(screen.getAllByText('Required').length).toBeGreaterThan(0)
    expect(screen.getByText(/price must be a non-negative amount/i)).toBeInTheDocument()
    expect(screen.getByText(/seats must be a non-negative whole number/i)).toBeInTheDocument()
  })

  it('submits trimmed fields, UTC date-time, free price and zero seats then displays returned data', async () => {
    const onCreateEvent = vi.fn().mockResolvedValue({ ok: true, event: { id: 'server-42', eventCode: 'JAZZ-1', name: 'Jazz Night', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00.000Z', ticketPrice: 0, availableSeats: 0 } })
    const user = renderCreate(onCreateEvent)
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    fillForm()
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(onCreateEvent).toHaveBeenCalledWith({ name: 'Jazz Night', eventCode: 'JAZZ-1', category: 'Music', venue: 'Main Hall', dateTime: '2028-06-02T18:30:00.000Z', ticketPrice: 0, availableSeats: 0 })
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/created/i)
  })

  it('shows an unconnected state without inventing a success', async () => {
    const user = renderCreate(null)
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    expect(screen.getByText(/creation service is not connected/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create event' })).toBeDisabled()
  })

  it('keeps values after a duplicate-code response', async () => {
    const onCreateEvent = vi.fn().mockResolvedValue({ ok: false, reason: 'DUPLICATE_CODE', message: 'Code already exists' })
    const user = renderCreate(onCreateEvent)
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    fillForm()
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(await screen.findByText('Code already exists')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Event code' })).toHaveValue('  JAZZ-1  ')
  })

  it('disables fields and submission while creation is pending', async () => {
    let resolve!: (value: { ok: false, reason: string, message: string }) => void
    const onCreateEvent = vi.fn().mockImplementation(() => new Promise(result => { resolve = result }))
    const user = renderCreate(onCreateEvent)
    await user.click(screen.getByRole('link', { name: 'Create event' }))
    fillForm()
    await user.click(screen.getByRole('button', { name: 'Create event' }))
    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Event name' })).toBeDisabled()
    resolve({ ok: false, reason: 'REQUEST_FAILED', message: 'Creation failed.' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Creation failed.')
    expect(onCreateEvent).toHaveBeenCalledTimes(1)
  })
})
