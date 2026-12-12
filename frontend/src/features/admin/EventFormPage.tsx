import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import { validateEvent, type EventFormErrors, type EventFormValues } from './eventValidation'
import type { CreateEvent, EventInput } from './admin.types'

const initialValues: EventFormValues = { name: '', eventCode: '', category: '', venue: '', date: '', time: '', ticketPrice: '', availableSeats: '' }

interface EventFormPageProps {
  onCreateEvent?: CreateEvent
  onCreated: (event: EventInput & { id: string }) => void
}

export default function EventFormPage({ onCreateEvent, onCreated }: EventFormPageProps) {
  const navigate = useNavigate()
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<EventFormErrors>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !onCreateEvent) return
    const result = validateEvent(values, true)
    setErrors(result.errors)
    if (!result.input) return
    setPending(true)
    setMessage('')
    try {
      const response = await onCreateEvent(result.input as EventInput)
      if (response.ok) {
        onCreated(response.event)
        navigate('/admin/events')
      } else {
        if (response.reason === 'DUPLICATE_CODE') setErrors(previous => ({ ...previous, eventCode: response.message }))
        else setMessage(response.message)
      }
    } catch {
      setMessage('Event creation failed. Please try again.')
    } finally {
      setPending(false)
    }
  }

  function field(key: keyof EventFormValues, label: string, type = 'text') {
    const id = `event-${key}`
    return <div className="admin-form-field" key={key}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={values[key]} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${id}-error` : undefined} disabled={pending} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setErrors(previous => ({ ...previous, [key]: undefined })); setMessage('') }} />
      {errors[key] && <span id={`${id}-error`} className="admin-field-error">{errors[key]}</span>}
    </div>
  }

  return <AdminLayout title="Create event">
    <h1>Create event</h1>
    {!onCreateEvent && <p className="admin-form-notice">Event creation service is not connected yet.</p>}
    <form className="admin-event-form" noValidate onSubmit={submit}>
      {field('name', 'Event name')}
      {field('eventCode', 'Event code')}
      {field('category', 'Category')}
      {field('venue', 'Venue')}
      {field('date', 'Event date', 'date')}
      {field('time', 'Event time', 'time')}
      {field('ticketPrice', 'Ticket price (INR)', 'number')}
      {field('availableSeats', 'Initial available seats', 'number')}
      {message && <p role="alert" className="admin-field-error">{message}</p>}
      <div className="admin-form-actions"><Link to="/admin/events">Cancel</Link><button type="submit" disabled={!onCreateEvent || pending}>{pending ? 'Creating…' : 'Create event'}</button></div>
    </form>
  </AdminLayout>
}
