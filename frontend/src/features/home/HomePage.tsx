import { useEffect, useState } from 'react'
import { ApiError } from '../../api'
import { useOptionalAuth } from '../auth/AuthContext'
import EventDiscovery, { type EventState } from '../events/EventDiscovery'
import { emptyFilters, getCategories, getEventResults, type EventFilters } from '../events/eventFilters'
import type { Event } from '../events/event.types'
import CustomerLayout from './CustomerLayout'

export default function HomePage({ eventState }: { eventState?: EventState }) {
  const auth = useOptionalAuth()
  const [filters, setFilters] = useState<EventFilters>(emptyFilters)
  const [liveState, setLiveState] = useState<EventState>({ status: 'loading' })
  const [allEvents, setAllEvents] = useState<Event[]>([])
  const [reload, setReload] = useState(0)
  const request = auth?.request
  const token = auth?.session?.token
  const filterKey = JSON.stringify(filters)

  useEffect(() => {
    if (eventState || !token || !request) return
    const controller = new AbortController()
    setLiveState({ status: 'loading' })
    request<{ events: Event[] }>('/api/events', { signal: controller.signal })
      .then(result => { setAllEvents(result.events); if (!Object.values(filters).some(Boolean)) setLiveState({ status: 'ready', events: result.events }) })
      .catch(error => { if (error?.name !== 'AbortError') setLiveState({ status: 'error', message: error instanceof ApiError ? error.message : 'Could not load events.', onRetry: () => setReload(value => value + 1) }) })
    return () => controller.abort()
    // A fresh list is needed after sign-in or an explicit retry.
  }, [eventState, token, request, reload])

  useEffect(() => {
    if (!eventState && token && !Object.values(filters).some(Boolean)) setLiveState({ status: 'ready', events: allEvents })
  }, [eventState, token, filterKey, allEvents])

  useEffect(() => {
    if (eventState || !token || !request || !Object.values(filters).some(Boolean)) return
    if (Object.values(getEventResults([], filters).errors).some(Boolean)) return
    const controller = new AbortController()
    const query = new URLSearchParams()
    const values: Record<string, string> = { name: filters.search.trim(), venue: filters.venue.trim(), category: filters.category,
      fromDate: filters.startDate, toDate: filters.endDate, minPrice: filters.minPrice, maxPrice: filters.maxPrice }
    for (const [key, value] of Object.entries(values)) if (value) query.set(key, value)
    setLiveState({ status: 'loading' })
    request<{ events: Event[] }>(`/api/events/search?${query}`, { signal: controller.signal })
      .then(result => setLiveState({ status: 'ready', events: result.events }))
      .catch(error => { if (error?.name !== 'AbortError') setLiveState({ status: 'error', message: error instanceof ApiError ? error.message : 'Could not search events.', onRetry: () => setReload(value => value + 1) }) })
    return () => controller.abort()
  }, [eventState, token, request, filterKey, reload])

  const liveEventState = !auth ? { status: 'not-connected' } as EventState
    : !token ? { status: 'error', message: 'Sign in to explore events.' } as EventState
    : Object.values(filters).some(Boolean) ? liveState : allEvents.length ? { status: 'ready', events: allEvents } as EventState : liveState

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

    <EventDiscovery eventState={eventState ?? liveEventState} filters={filters} onFiltersChange={setFilters} serverFiltered={!eventState && !!auth} availableCategories={!eventState && auth ? getCategories(allEvents) : undefined} />
  </CustomerLayout>
}
