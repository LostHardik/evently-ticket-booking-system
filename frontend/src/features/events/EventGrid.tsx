import EventCard from './EventCard'
import type { Event } from './event.types'

interface EventGridProps {
  events: Event[]
  now?: Date
  onBook?: (event: Event) => void
}

export default function EventGrid({ events, now, onBook }: EventGridProps) {
  if (events.length === 0) return <p className="events-empty-state">No upcoming events are available.</p>

  return <div className="event-grid">
    {events.map((event) => <EventCard key={event.id} event={event} now={now} onBook={onBook} />)}
  </div>
}
