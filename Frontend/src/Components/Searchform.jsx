import { Button, Form, Spinner } from 'react-bootstrap';
import StationAutocomplete from './StationAutocomplete';
import { useRegion } from '../context/useRegion';
import { timeLabel } from '../utils/regions';
import { toDatetimeLocalValue, fromDatetimeLocalValue } from '../utils/transportUtils';
import '../css/SearchForm.css';

/**
 * The journey search form, laid out for the planner's side panel: From and
 * To stacked with a swap button between them, then when, then any extra
 * options the page passes in (mode chips, accessibility), then Search.
 */
export default function SearchForm({
  fromQuery, setFromQuery,
  toQuery,   setToQuery,
  selectedFrom, setSelectedFrom,
  selectedTo,   setSelectedTo,
  departure, setDeparture,
  onSearch, onSwap,
  isLoading,
  error,
  children,
}) {
  const { city } = useRegion();
  return (
    <form
      className="search-panel"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch();
      }}
    >
      <div className="search-panel-stations">
        <div className="search-panel-rail" aria-hidden="true">
          <span className="search-panel-dot search-panel-dot-from" />
          <span className="search-panel-line" />
          <span className="search-panel-dot search-panel-dot-to" />
        </div>
        <div className="search-panel-fields">
          <StationAutocomplete
            label="From"
            placeholder="Stop, place or address"
            myLocation
            value={fromQuery}
            onChange={setFromQuery}
            selected={selectedFrom}
            onSelect={setSelectedFrom}
          />
          <StationAutocomplete
            label="To"
            placeholder="Stop, place or address"
            value={toQuery}
            onChange={setToQuery}
            selected={selectedTo}
            onSelect={setSelectedTo}
          />
        </div>
        <button type="button" className="search-panel-swap" onClick={onSwap} aria-label="Swap origin and destination">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none">
            <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="search-panel-when">
        <Form.Label htmlFor="plan-departure">Departure ({timeLabel(city)})</Form.Label>
        <Form.Control
          id="plan-departure"
          type="datetime-local"
          value={toDatetimeLocalValue(departure)}
          onChange={(e) => {
            const iso = fromDatetimeLocalValue(e.target.value);
            if (iso) setDeparture(iso);
          }}
        />
      </div>

      {children}

      <Button type="submit" variant="primary" className="search-panel-submit" disabled={isLoading}>
        {isLoading ? <Spinner size="sm" /> : 'Search Journeys'}
      </Button>
      {error && <p className="form-hint-error" role="alert">{error}</p>}
    </form>
  );
}
