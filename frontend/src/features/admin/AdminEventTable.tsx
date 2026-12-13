import { formatEventDate, formatPrice } from '../events/eventPresentation'
import type { Event } from '../events/event.types'
import { Link } from 'react-router-dom'

interface AdminEventTableProps {
  events: readonly Event[]
  now: Date
  onDelete: (event: Event, trigger: HTMLButtonElement) => void
  onAddSeats: (event: Event, trigger: HTMLButtonElement) => void
}

function eventStatus(event: Event, now: Date): string {
  if (new Date(event.dateTime).getTime() <= now.getTime()) return 'Started'
  return event.availableSeats <= 0 ? 'Sold out' : 'Upcoming'
}

export default function AdminEventTable({ events, now, onDelete, onAddSeats }: AdminEventTableProps) {
  return <div className="admin-table-scroll" tabIndex={0} aria-label="Scrollable event table">
    <table className="admin-event-table" aria-label="Events">
      <thead>
        <tr>
          <th scope="col">Event</th>
          <th scope="col">Code</th>
          <th scope="col">Category</th>
          <th scope="col">Venue</th>
          <th scope="col">Date and time</th>
          <th scope="col">Ticket price</th>
          <th scope="col">Available seats</th>
          <th scope="col">Status</th>
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>{events.map(event => {
        const status = eventStatus(event, now)
        return <tr key={event.id}>
          <th scope="row">{event.name}</th>
          <td><span aria-hidden="true">Code</span>{event.eventCode}</td>
          <td><span aria-hidden="true">Category</span>{event.category}</td>
          <td><span aria-hidden="true">Venue</span>{event.venue}</td>
          <td><span aria-hidden="true">Date and time</span>{formatEventDate(event.dateTime)}</td>
          <td><span aria-hidden="true">Ticket price</span>{formatPrice(event.ticketPrice)}</td>
          <td><span aria-hidden="true">Available seats</span>{event.availableSeats}</td>
          <td><span className={`admin-event-status admin-event-status-${status.toLowerCase().replace(' ', '-')}`}>{status}</span></td>
          <td className="admin-row-actions">
            <Link to={`/admin/events/${encodeURIComponent(event.id)}/edit`}>Edit event</Link>
            <button type="button" onClick={click => onAddSeats(event, click.currentTarget)}>Add seats</button>
            <button type="button" onClick={click => onDelete(event, click.currentTarget)}>Delete event</button>
          </td>
        </tr>
      })}</tbody>
    </table>
  </div>
}
