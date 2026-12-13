import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AdminLayout from './AdminLayout'
import { prepareCover } from './coverImage'
import { validateEvent, type EventFormErrors, type EventFormValues } from './eventValidation'
import type { CreateEvent, EventDetailsInput, EventInput, UpdateEvent } from './admin.types'
import type { Event } from '../events/event.types'

const initialValues: EventFormValues = { name: '', eventCode: '', category: '', venue: '', date: '', time: '', ticketPrice: '', availableSeats: '' }

interface EventFormPageProps {
  onCreateEvent?: CreateEvent
  onUpdateEvent?: UpdateEvent
  existingEvent?: Event
  onSaved: (event: Event) => void
}

export default function EventFormPage({ onCreateEvent, onUpdateEvent, existingEvent, onSaved }: EventFormPageProps) {
  const navigate = useNavigate()
  const [values, setValues] = useState<EventFormValues>(() => existingEvent ? {
    name: existingEvent.name, eventCode: existingEvent.eventCode, category: existingEvent.category, venue: existingEvent.venue,
    date: new Date(existingEvent.dateTime).toISOString().slice(0, 10), time: new Date(existingEvent.dateTime).toISOString().slice(11, 16),
    ticketPrice: String(existingEvent.ticketPrice), availableSeats: String(existingEvent.availableSeats),
  } : initialValues)
  const [errors, setErrors] = useState<EventFormErrors>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [coverChange, setCoverChange] = useState<string | null>()
  const [processing, setProcessing] = useState(false)
  const [imageError, setImageError] = useState('')
  const preview = coverChange === undefined ? existingEvent?.coverImage : coverChange
  const service = existingEvent ? onUpdateEvent : onCreateEvent
  const title = existingEvent ? 'Edit event' : 'Create event'

  async function selectCover(file: File) {
    setProcessing(true)
    setImageError('')
    try {
      setCoverChange(await prepareCover(file))
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Choose a different image.')
    } finally {
      setProcessing(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || processing || !service) return
    const result = validateEvent(values, !existingEvent)
    setErrors(result.errors)
    if (!result.input) return
    if (coverChange !== undefined) result.input.coverImage = coverChange
    setPending(true)
    setMessage('')
    try {
      const response = existingEvent
        ? await onUpdateEvent!(existingEvent.id, result.input as EventDetailsInput)
        : await onCreateEvent!(result.input as EventInput)
      if (response.ok && response.event.id && (!existingEvent || response.event.id === existingEvent.id)) {
        onSaved(response.event)
        navigate('/admin/events')
      } else if (response.ok) {
        setMessage('The service returned an invalid event. Please retry.')
      } else {
        if (response.reason === 'DUPLICATE_CODE') setErrors(previous => ({ ...previous, eventCode: response.message }))
        else {
          setMessage(response.message)
          if (response.fieldErrors) {
            const { dateTime, ...fieldErrors } = response.fieldErrors
            setErrors(previous => ({ ...previous, ...fieldErrors, ...(dateTime ? { date: dateTime } : {}) }))
          }
        }
      }
    } catch {
      setMessage(`Event ${existingEvent ? 'update' : 'creation'} failed. Please try again.`)
    } finally {
      setPending(false)
    }
  }

  function field(key: keyof EventFormValues, label: string, type = 'text') {
    const id = `event-${key}`
    return <div className="admin-form-field" key={key}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} step={type === 'number' ? key === 'ticketPrice' ? '0.01' : '1' : undefined} value={values[key]} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${id}-error` : undefined} disabled={pending} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setErrors(previous => ({ ...previous, [key]: undefined })); setMessage('') }} />
      {errors[key] && <span id={`${id}-error`} className="admin-field-error">{errors[key]}</span>}
    </div>
  }

  return <AdminLayout title={title}>
    <h1>{title}</h1>
    <p className="admin-form-hint">Enter the event date and time in UTC.</p>
    {!service && <p className="admin-form-notice">Event {existingEvent ? 'update' : 'creation'} service is not connected yet.</p>}
    <form className="admin-event-form" noValidate onSubmit={submit}>
      {field('name', 'Event name')}
      {field('eventCode', 'Event code')}
      {field('category', 'Category')}
      {field('venue', 'Venue')}
      {field('date', 'Event date', 'date')}
      {field('time', 'Event time', 'time')}
      {field('ticketPrice', 'Ticket price (INR)', 'number')}
      {!existingEvent && field('availableSeats', 'Initial available seats', 'number')}
      <div className="cover-field">
        <label htmlFor="event-cover">Event image <span>(optional)</span></label>
        <div className="cover-picker">
          {preview ? <img src={preview} alt="Event cover preview" /> :
            <div className="cover-empty" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/>
                <path d="m4 18 5-5 3 3 4-5 5 6"/>
              </svg>
            </div>}
          <div>
            <div className="cover-actions">
              <span className="choose-cover">
                {preview ? 'Replace image' : 'Upload image'}
                <input id="event-cover" type="file" accept="image/jpeg,image/png,image/webp"
                  aria-describedby="cover-hint" disabled={pending || processing}
                  onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void selectCover(file)
                  }} />
              </span>
              {preview && <button type="button" disabled={pending || processing} onClick={() => {
                setCoverChange(existingEvent?.coverImage ? null : undefined)
                setImageError('')
              }}>Remove image</button>}
            </div>
            <p id="cover-hint">JPG, PNG or WebP up to 5 MB. Cropped to 16:9.</p>
            {processing && <p role="status">Preparing image…</p>}
            {imageError && <p role="alert" className="admin-field-error">{imageError}</p>}
          </div>
        </div>
      </div>
      {message && <p role="alert" className="admin-field-error">{message}</p>}
      {pending && <p role="status">Saving event…</p>}
      <div className="admin-form-actions"><Link to="/admin/events">Cancel</Link><button type="submit" disabled={!service || pending || processing}>{pending ? 'Saving…' : existingEvent ? 'Save changes' : 'Create event'}</button></div>
    </form>
  </AdminLayout>
}
