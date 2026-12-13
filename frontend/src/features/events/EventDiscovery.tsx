import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EventGrid from './EventGrid'
import FilterPanel from './FilterPanel'
import { emptyFilters, getCategories, getEventResults, type EventFilters } from './eventFilters'
import type { Event } from './event.types'

export type EventState =
  | { status: 'not-connected' }
  | { status: 'loading' }
  | { status: 'ready', events: Event[] }
  | { status: 'error', message: string, onRetry?: () => void }

interface EventDiscoveryProps {
  eventState: EventState
  filters: EventFilters
  onFiltersChange: (filters: EventFilters) => void
  serverFiltered?: boolean
  availableCategories?: string[]
}

export default function EventDiscovery({ eventState, filters, onFiltersChange, serverFiltered = false, availableCategories }: EventDiscoveryProps) {
  const navigate = useNavigate()
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const events = eventState.status === 'ready' ? eventState.events : []
  const categories = availableCategories ?? getCategories(events)
  const results = serverFiltered ? { events, errors: getEventResults([], filters).errors } : getEventResults(events, filters)

  return <section className="upcoming-section customer-container" id="upcoming-events" aria-labelledby="upcoming-heading">
    <div className="discovery-heading">
      <div className="section-heading">
        <p className="section-eyebrow">EXPLORE</p>
        <h2 id="upcoming-heading">Upcoming Events</h2>
      </div>
      <button className="filter-toggle" type="button" aria-controls="event-filters" aria-expanded={filtersExpanded} onClick={() => setFiltersExpanded((current) => !current)}>Filters</button>
    </div>
    <div className="discovery-layout">
      <FilterPanel filters={filters} errors={results.errors} categories={categories} onChange={onFiltersChange} expanded={filtersExpanded} />
      <div className="discovery-results">
        {results.errors.date && <p id="date-error" className="filter-error" role="alert">{results.errors.date}</p>}
        {results.errors.price && <p id="price-error" className="filter-error" role="alert">{results.errors.price}</p>}
        {eventState.status === 'not-connected' && <div className="discovery-message"><h3>Events are coming soon</h3><p>The event service is not connected yet. Event listings will appear here once it is available.</p></div>}
        {eventState.status === 'loading' && <p className="discovery-message" role="status">Loading events…</p>}
        {eventState.status === 'error' && <div className="discovery-message" role="alert"><p>{eventState.message}</p>{eventState.onRetry && <button type="button" onClick={eventState.onRetry}>Retry</button>}</div>}
        {eventState.status === 'ready' && events.length === 0 && (serverFiltered && Object.values(filters).some(Boolean)
          ? <div className="discovery-message"><h3>No matching events</h3><button type="button" onClick={() => onFiltersChange(emptyFilters)}>Clear filters</button></div>
          : <EventGrid events={[]} />)}
        {eventState.status === 'ready' && events.length > 0 && results.events.length === 0 && <div className="discovery-message"><h3>No matching events</h3><p>Try changing your search or filters.</p><button type="button" onClick={() => onFiltersChange(emptyFilters)}>Clear filters</button></div>}
        {eventState.status === 'ready' && results.events.length > 0 && <><p className="result-count">{results.events.length} {results.events.length === 1 ? 'event' : 'events'} found</p><EventGrid events={results.events} onBook={event => navigate(`/events/${encodeURIComponent(event.id)}`)} /></>}
      </div>
    </div>
  </section>
}
