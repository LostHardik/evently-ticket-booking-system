import { emptyFilters, type EventFilters } from './eventFilters'

interface FilterPanelProps {
  filters: EventFilters
  categories: string[]
  onChange: (filters: EventFilters) => void
  expanded: boolean
}

export default function FilterPanel({ filters, categories, onChange, expanded }: FilterPanelProps) {
  const update = (field: keyof EventFilters, value: string) => onChange({ ...filters, [field]: value })

  return <aside className={`filter-panel${expanded ? ' filter-panel-open' : ''}`} id="event-filters" aria-label="Event filters">
    <div className="filter-panel-heading">
      <h3>Filters</h3>
      <button type="button" onClick={() => onChange(emptyFilters)}>Clear all filters</button>
    </div>
    <div className="filter-fields">
      <label>Category
        <select value={filters.category} onChange={(event) => update('category', event.target.value)} disabled={categories.length === 0}>
          <option value="">All categories</option>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </select>
      </label>
      <label>Venue
        <input type="search" value={filters.venue} onChange={(event) => update('venue', event.target.value)} placeholder="Search venues" />
      </label>
      <div className="filter-field-pair">
        <label>Start date<input type="date" value={filters.startDate} onChange={(event) => update('startDate', event.target.value)} /></label>
        <label>End date<input type="date" value={filters.endDate} onChange={(event) => update('endDate', event.target.value)} /></label>
      </div>
      <div className="filter-field-pair">
        <label>Minimum price<input type="number" min="0" step="any" value={filters.minPrice} onChange={(event) => update('minPrice', event.target.value)} placeholder="₹ Min" /></label>
        <label>Maximum price<input type="number" min="0" step="any" value={filters.maxPrice} onChange={(event) => update('maxPrice', event.target.value)} placeholder="₹ Max" /></label>
      </div>
    </div>
  </aside>
}
