import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { Event } from '../events/event.types'

interface DeleteEventDialogProps {
  event: Event
  pending: boolean
  error: string
  serviceAvailable: boolean
  onClose: () => void
  onConfirm: () => void
}

export default function DeleteEventDialog({ event, pending, error, serviceAvailable, onClose, onConfirm }: DeleteEventDialogProps) {
  const keepRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => { keepRef.current?.focus() }, [])
  useEffect(() => { if (pending) dialogRef.current?.focus(); else if (error) confirmRef.current?.focus() }, [pending, error])
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !pending) { event.preventDefault(); onClose() }
    if (event.key !== 'Tab') return
    if (pending) { event.preventDefault(); return }
    if (!serviceAvailable) {
      event.preventDefault()
      keepRef.current?.focus()
    } else if (event.shiftKey && document.activeElement === keepRef.current) {
      event.preventDefault(); confirmRef.current?.focus()
    } else if (!event.shiftKey && document.activeElement === confirmRef.current) {
      event.preventDefault(); keepRef.current?.focus()
    }
  }
  return <div className="cancel-dialog-backdrop">
    <div ref={dialogRef} className="cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-event-title" aria-describedby="delete-event-description" tabIndex={-1} onKeyDown={onKeyDown}>
      <h2 id="delete-event-title">Delete event?</h2>
      <p id="delete-event-description">Delete {event.name} ({event.eventCode})? Existing bookings remain in customers' history, and eligible bookings can still be cancelled.</p>
      {!serviceAvailable && <p className="admin-form-notice">Event deletion service is not connected yet.</p>}
      {error && <p className="cancel-error" role="alert">{error}</p>}
      <div className="cancel-dialog-actions">
        <button ref={keepRef} type="button" disabled={pending} onClick={onClose}>Keep event</button>
        <button ref={confirmRef} className="cancel-confirm" type="button" disabled={!serviceAvailable || pending} onClick={onConfirm}>{pending ? 'Deleting…' : 'Confirm deletion'}</button>
      </div>
    </div>
  </div>
}
