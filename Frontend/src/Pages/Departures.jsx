import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Container } from 'react-bootstrap';
import { useNow } from '../hooks/useNow';
import { formatTime, productFilterParams } from '../utils/transportUtils';
import { toggleInSet } from '../utils/sets';
import FlapTime from '../Components/FlapTime';
import DepartureBoard from '../Components/DepartureBoard';
import SegmentedToggle from '../Components/ui/SegmentedToggle';
import ModeFilterChips from '../Components/ui/ModeFilterChips';
import { useResolvedStation } from '../hooks/useResolvedStation';
import { isLegacyStopId } from '../utils/stations';
import '../css/Departures.css';

export default function Departures() {
  const { stopId: idParam } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  // The view lives in the URL, so a shared link opens the same way.
  const view = searchParams.get('view') === 'board' ? 'board' : 'lines';
  const setView = (v) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === 'board') next.set('view', 'board');
        else next.delete('view');
        return next;
      },
      { replace: true }
    );
  const nameParam = searchParams.get('name');

  // An all-digits id is from the old data source (a bookmarked or shared
  // link) and the current one rejects it. If the link carries a station
  // name, look the station up by that; if not, there's nothing to go on.
  const legacy = isLegacyStopId(idParam);
  const resolved = useResolvedStation(nameParam ? { name: nameParam } : null, legacy);
  const stopId = legacy ? resolved.data?.id : idParam;
  const lookupFailed = legacy && (!nameParam || resolved.isError || (resolved.isSuccess && !resolved.data));
  const stationName = nameParam || resolved.data?.name || 'Departures';

  const now = useNow(1000);
  // Countdowns on the line cards only need minute precision; a separate,
  // slower clock keeps the 1 s header tick from re-rendering every card.
  const minuteNow = useNow(20_000);
  const [activeFilters, setActiveFilters] = useState(() => new Set());

  const toggleFilter = (key) => setActiveFilters((prev) => toggleInSet(prev, key));

  // No chips active means no filtering at all — the API only excludes a
  // product when its param is explicitly false, so an active selection
  // means "exclude everything not selected", not "include only these".
  // Memoized so the ticking clock's re-render every second doesn't hand
  // DepartureBoard a new object identity it has no way to tell apart from
  // an actual filter change — that would defeat the memoization below.
  const filters = useMemo(() => productFilterParams(activeFilters), [activeFilters]);

  return (
    <Container fluid="lg" className="departures-page py-4">
      <div className="departures-header">
        <div className="departures-title">
          <span className="section-eyebrow">Live departures</span>
          <h1 className="departures-station-name">{stationName}</h1>
          {stopId && (
            <div className="departures-actions">
              <Link
                className="icon-btn"
                to={`/plan?${new URLSearchParams({ from: stopId, fromName: stationName })}`}
              >
                Plan from here
              </Link>
              <Link
                className="icon-btn icon-btn-primary"
                to={`/departures/${encodeURIComponent(stopId)}/display?${new URLSearchParams({ name: stationName })}`}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none">
                  <rect x="3" y="4" width="18" height="12" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                Station display
              </Link>
            </div>
          )}
        </div>
        <FlapTime value={formatTime(now)} size="lg" />
      </div>

      <div className="departures-controls">
        <SegmentedToggle
          label="Board layout"
          value={view}
          onChange={setView}
          options={[
            { value: 'lines', label: 'By line' },
            { value: 'board', label: 'Board' },
          ]}
        />
        <ModeFilterChips active={activeFilters} onToggle={toggleFilter} />
      </div>

      {stopId ? (
        <DepartureBoard stopId={stopId} filters={filters} stationName={stationName} view={view} now={minuteNow} />
      ) : (
        <div className="departures-lookup" role="status">
          {lookupFailed ? (
            <>
              <p className="departures-lookup-text">STATION NOT FOUND</p>
              <p className="departures-lookup-hint">
                This link uses a station id from before the data source changed, and no station name came with it.{' '}
                <Link to="/">Back home</Link>
              </p>
            </>
          ) : (
            <p className="departures-lookup-text">LOOKING UP STATION…</p>
          )}
        </div>
      )}
    </Container>
  );
}
