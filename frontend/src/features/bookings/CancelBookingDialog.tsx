import { useEffect, useRef } from 'react'
import type { BookingRecord } from './booking.types'

interface CancelBookingDialogProps {
  booking: BookingRecord
  pending: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}

export default function CancelBookingDialog({ booking, pending, error, onClose, onConfirm }: CancelBookingDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => { confirmRef.current?.focus() }, [])
  useEffect(() => {
    if (pending) dialogRef.current?.focus()
    else if (error) confirmRef.current?.focus()
  }, [pending, error])

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!pending) onClose()
    }
    if (event.key === 'Tab' && pending) event.preventDefault()
    else if (event.key === 'Tab') {
      const first = keepRef.current
      const last = confirmRef.current
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
  }

  return <div className="cancel-dialog-backdrop">
    <div ref={dialogRef} className="cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="cancel-dialog-title" aria-describedby="cancel-dialog-description" tabIndex={-1} onKeyDown={handleKeyDown}>
      <h2 id="cancel-dialog-title">Cancel booking?</h2>
      <p id="cancel-dialog-description">This will cancel your reservation for {booking.eventName}. Please confirm before continuing.</p>
      <dl className="event-details">
        <div><dt>Event</dt><dd>{booking.eventName}</dd></div>
        <div><dt>Booking reference</dt><dd>{booking.id}</dd></div>
        <div><dt>Reserved tickets</dt><dd>{booking.tickets} tickets</dd></div>
      </dl>
      {error && <p className="cancel-error" role="alert">{error}</p>}
      <div className="cancel-dialog-actions">
        <button ref={keepRef} type="button" disabled={pending} onClick={onClose}>Keep booking</button>
        <button ref={confirmRef} className="cancel-confirm" type="button" disabled={pending} onClick={onConfirm}>Confirm cancellation</button>
      </div>
    </div>
  </div>
}
