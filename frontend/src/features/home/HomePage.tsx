import { useState } from 'react'
import EventDiscovery, { type EventState } from '../events/EventDiscovery'
import { emptyFilters, type EventFilters } from '../events/eventFilters'
import CustomerLayout from './CustomerLayout'

export default function HomePage({ eventState = { status: 'not-connected' } }: { eventState?: EventState }) {
  const [filters, setFilters] = useState<EventFilters>(emptyFilters)

  return <CustomerLayout search={filters.search} onSearchChange={(search) => setFilters((current) => ({ ...current, search }))}>
    <section className="home-hero" aria-labelledby="home-heading">
      <div className="customer-container hero-inner">
        <div className="hero-content">
          <p className="hero-eyebrow">DISCOVER WHAT'S NEXT</p>
          <h1 id="home-heading">Your next experience awaits.</h1>
          <p className="hero-description">Discover upcoming events and book your tickets.</p>
          <a className="hero-action" href="#upcoming-events">Explore Events <span aria-hidden="true">→</span></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-ring" />
          <div className="hero-art-ticket"><span>EVENTLY</span><span className="hero-art-star">✳</span></div>
        </div>
      </div>
    </section>

    <EventDiscovery eventState={eventState} filters={filters} onFiltersChange={setFilters} />
  </CustomerLayout>
}
