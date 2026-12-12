import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Event } from '../events/event.types'
import type { AddSeats } from './admin.types'

interface AddSeatsDialogProps {
  event: Event
  onAddSeats?: AddSeats
  onAdded: (event: Event) => void
  onClose: () => void
}

export default function AddSeatsDialog({ event, onAddSeats, onAdded, onClose }: AddSeatsDialogProps) {
  const [quantity, setQuantity] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => { if (pending) dialogRef.current?.focus(); else if (error) inputRef.current?.focus() }, [pending, error])
  const seats = Number(quantity)
  const valid = /^\d+$/.test(quantity.trim()) && Number.isSafeInteger(seats) && seats > 0 && Number.isSafeInteger(event.availableSeats + seats)

  async function submit() {
    if (pending || !onAddSeats) return
    if (!valid) { setError('Enter a positive whole number of seats within the supported range.'); return }
    setPending(true)
    setError('')
    try {
      const response = await onAddSeats(event.id, { seats })
      if (response.ok && response.event.id === event.id) { onAdded(response.event); onClose() }
      else if (!response.ok) setError(response.message)
      else setError('Seat update response did not match this event.')
    } catch { setError('Could not add seats. Please try again.') }
    finally { setPending(false) }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !pending) { event.preventDefault(); onClose() }
    if (event.key !== 'Tab') return
    if (pending) { event.preventDefault(); return }
    const last = onAddSeats ? confirmRef.current : cancelRef.current
    if (event.shiftKey && document.activeElement === inputRef.current) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); inputRef.current?.focus() }
  }

  return <div className="cancel-dialog-backdrop"><div ref={dialogRef} className="cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="add-seats-title" tabIndex={-1} onKeyDown={onKeyDown}>
    <h2 id="add-seats-title">Add seats</h2>
    <p>{event.name} ({event.eventCode})</p>
    <p>Current available seats: <strong>{event.availableSeats} seats</strong></p>
    <div className="admin-form-field"><label htmlFor="additional-seats">Additional seats</label><input ref={inputRef} id="additional-seats" type="number" min="1" step="1" value={quantity} disabled={pending} aria-invalid={Boolean(error)} aria-describedby={error ? 'additional-seats-error' : undefined} onChange={change => { setQuantity(change.target.value); setError('') }} /></div>
    <p>Estimated available seats: <strong>{valid ? event.availableSeats + seats : '—'} seats</strong></p>
    <p className="admin-summary-note">Estimate only. Bookings may change availability before the server confirms.</p>
    {!onAddSeats && <p className="admin-form-notice">Seat service is not connected yet.</p>}
    {error && <p id="additional-seats-error" className="cancel-error" role="alert">{error}</p>}
    <div className="cancel-dialog-actions"><button ref={cancelRef} type="button" disabled={pending} onClick={onClose}>Cancel</button><button ref={confirmRef} className="cancel-confirm" type="button" disabled={pending || !onAddSeats} onClick={submit}>{pending ? 'Adding…' : 'Confirm add seats'}</button></div>
  </div></div>
}
