import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useJourneys } from '../hooks/useJourneys';
import { useNow } from '../hooks/useNow';
import { getJourneys } from '../apis/api';
import { productFilterParams } from '../utils/transportUtils';
import { mergeJourneys, journeyKey } from '../utils/journey';
import { toggleInSet } from '../utils/sets';
import { parseCoordId, placeAt, shortWalk } from '../utils/places';
import SearchForm from '../Components/Searchform';
import ModeFilterChips from '../Components/ui/ModeFilterChips';
import JourneyResult from '../Components/planner/JourneyResult';
import '../css/PlanJourney.css';

// Leaflet stays out of this page's first paint: the map is its own chunk.
const JourneyMap = lazy(() => import('../Components/planner/JourneyMap'));

// searchParams.get() already URL-decodes — a second decodeURIComponent() is
// a double decode that throws URIError on a stray '%' in a station name.
// A "lat,lon" id is a place or address; it gets its position back so the
// map can pin it before any search.
function stationFromParams(searchParams, idKey, nameKey) {
  const id = searchParams.get(idKey);
  if (!id) return null;
  const name = searchParams.get(nameKey) || '';
  const point = parseCoordId(id);
  return point ? placeAt(point, name || 'Point on the map') : { id, name };
}

// What a search sends for one end: the id, and for a place its name.
const endOf = (place) => ({ id: place.id, name: place.name });

const NO_PAGES = { before: [], after: [], earlierRef: null, laterRef: null };

export default function PlanJourney() {
  // App.jsx keys this component by location.search, so navigating to /plan
  // with new query params (e.g. from Commutes or QuickSearch) remounts it —
  // these lazy initializers re-run instead of needing an effect + setState
  // to re-sync stale state.
  const [searchParams] = useSearchParams();

  const [selectedFrom, setSelectedFrom] = useState(() => stationFromParams(searchParams, 'from', 'fromName'));
  const [selectedTo,   setSelectedTo]   = useState(() => stationFromParams(searchParams, 'to', 'toName'));
  const [fromQuery, setFromQuery] = useState(() => selectedFrom?.name || '');
  const [toQuery,   setToQuery]   = useState(() => selectedTo?.name || '');
  const [departure, setDeparture] = useState(() => new Date().toISOString());
  const [activeModes, setActiveModes] = useState(() => new Set());
  const [accessible, setAccessible] = useState(false);
  const [searchTriggered, setSearchTriggered] = useState(0);
  const [validationError, setValidationError] = useState('');

  // What the last search asked for. The query is keyed on this, not on the
  // live form: keyed on the form, picking the second station searched at once
  // and every step of the date picker fired another search — each one a
  // Transitous /plan request, which their usage policy asks apps to keep
  // light. Arriving with both stations in the URL (Quick Search, a commute)
  // still searches straight away. Mode chips and the accessibility switch
  // apply on the next Search, for the same reason.
  const [submitted, setSubmitted] = useState(() =>
    selectedFrom && selectedTo
      ? { from: selectedFrom.id, fromName: selectedFrom.name, to: selectedTo.id, toName: selectedTo.name, departure }
      : {}
  );

  const { data, isLoading, error } = useJourneys(submitted, searchTriggered);

  // Earlier/Later pages, fetched on demand and merged around the first page.
  const [pages, setPages] = useState(NO_PAGES);
  const [paging, setPaging] = useState(null); // 'before' | 'after' | null
  const [pageError, setPageError] = useState('');

  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [expanded, setExpanded] = useState(() => new Set());
  const [mapLarge, setMapLarge] = useState(false);

  const now = useNow(15_000);

  const journeys = useMemo(() => {
    const base = data?.journeys ?? [];
    return mergeJourneys(mergeJourneys(base, pages.before, 'before'), pages.after, 'after');
  }, [data, pages]);

  const resetResultsView = () => {
    setPages(NO_PAGES);
    setPageError('');
    setSelected(0);
    setHovered(null);
    setExpanded(new Set());
  };

  const handleSearch = () => {
    // Typing a full station name isn't the same as selecting it from the
    // dropdown — only a pick sets selectedFrom/selectedTo.id. Without this,
    // pressing Search on typed-but-unselected text did nothing at all.
    if (!selectedFrom?.id || !selectedTo?.id) {
      setValidationError('Pick a stop, place or address from the list for both From and To, or click the map.');
      return;
    }
    setValidationError('');
    const products = productFilterParams(activeModes);
    const from = endOf(selectedFrom);
    const to = endOf(selectedTo);
    setSubmitted({
      from: from.id,
      fromName: from.name,
      to: to.id,
      toName: to.name,
      departure,
      ...(Object.keys(products).length ? { products } : {}),
      ...(accessible ? { accessibility: true } : {}),
    });
    resetResultsView();
    // Bumping searchTriggered changes the query key, so pressing Search again
    // with the same inputs still fetches fresh results.
    setSearchTriggered((n) => n + 1);
  };

  const handleSwap = () => {
    setSelectedFrom(selectedTo);
    setSelectedTo(selectedFrom);
    setFromQuery(toQuery);
    setToQuery(fromQuery);
  };

  // A point picked on the map fills From or To, as if it had been searched.
  const pickOnMap = useCallback((end, place) => {
    setValidationError('');
    if (end === 'from') {
      setSelectedFrom(place);
      setFromQuery(place.name);
    } else {
      setSelectedTo(place);
      setToQuery(place.name);
    }
  }, []);

  const loadPage = async (where) => {
    const ref =
      where === 'before' ? pages.earlierRef ?? data?.earlierRef : pages.laterRef ?? data?.laterRef;
    if (!ref || paging) return;
    setPaging(where);
    setPageError('');
    try {
      const page = await getJourneys({
        ...submitted,
        ...(where === 'before' ? { earlierThan: ref } : { laterThan: ref }),
      });
      const incoming = page?.journeys ?? [];
      setPages((prev) =>
        where === 'before'
          ? { ...prev, before: mergeJourneys(prev.before, incoming, 'before'), earlierRef: page?.earlierRef ?? null }
          : { ...prev, after: mergeJourneys(prev.after, incoming, 'after'), laterRef: page?.laterRef ?? null }
      );
      // Prepending would silently move the selection onto a different
      // journey; keep the same one selected.
      if (where === 'before') {
        const added = mergeJourneys(journeys, incoming, 'before').length - journeys.length;
        setSelected((i) => i + added);
      }
    } catch (e) {
      setPageError(e?.status === 429 ? 'Too many requests — try again in a moment.' : 'Could not load more connections.');
    } finally {
      setPaging(null);
    }
  };

  const onHover = useCallback((i) => setHovered(i), []);
  const onSelect = useCallback((i) => setSelected(i), []);
  const onToggleExpand = useCallback((i) => setExpanded((prev) => toggleInSet(prev, i)), []);

  const shown = journeys[hovered ?? selected] ?? null;
  // Picking places makes it easy to ask for a trip between two spots a few
  // minutes apart, which has no transit answer: say to walk instead.
  const walkInstead = submitted.from && !journeys.length ? shortWalk(selectedFrom, selectedTo) : null;
  const hasSearched = !!submitted.from;
  const canEarlier = !!(pages.earlierRef ?? data?.earlierRef);
  const canLater = !!(pages.laterRef ?? data?.laterRef);

  return (
    <motion.div
      className={`plan-shell${mapLarge ? ' plan-shell-map-large' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
    >
      <section className="plan-panel" aria-label="Journey search and results">
        <header className="plan-panel-header">
          <span className="section-eyebrow">Journey planner</span>
          <h1 className="plan-title">Where to?</h1>
        </header>

        <SearchForm
          fromQuery={fromQuery}     setFromQuery={setFromQuery}
          toQuery={toQuery}         setToQuery={setToQuery}
          selectedFrom={selectedFrom} setSelectedFrom={setSelectedFrom}
          selectedTo={selectedTo}     setSelectedTo={setSelectedTo}
          departure={departure}     setDeparture={setDeparture}
          onSearch={handleSearch}
          onSwap={handleSwap}
          isLoading={isLoading}
          error={validationError}
        >
          <details className="plan-options">
            <summary>
              Options
              {(activeModes.size > 0 || accessible) && (
                <span className="plan-options-count">{activeModes.size + (accessible ? 1 : 0)}</span>
              )}
            </summary>
            <div className="plan-options-body">
              <span className="plan-options-label">Only use</span>
              <ModeFilterChips
                active={activeModes}
                onToggle={(id) => setActiveModes((s) => toggleInSet(s, id))}
                label="Transport types to use"
                compact
              />
              <label className="switch-row">
                <input type="checkbox" checked={accessible} onChange={(e) => setAccessible(e.target.checked)} />
                <span className="switch-track" aria-hidden="true" />
                Step-free / wheelchair-accessible routes
              </label>
            </div>
          </details>
        </SearchForm>

        <div className="plan-results" aria-live="polite" aria-busy={isLoading}>
          {hasSearched && !isLoading && !error && journeys.length > 0 && (
            <div className="plan-results-head">
              <span className="plan-results-count">
                {journeys.length} connection{journeys.length === 1 ? '' : 's'}
              </span>
              <button type="button" className="icon-btn" onClick={() => setSearchTriggered((n) => n + 1)}>
                Refresh
              </button>
            </div>
          )}

          {error && <p className="plan-message">Could not load journeys. Please try again.</p>}

          {isLoading ? (
            <div className="journey-skeleton-list">
              {[0, 1, 2].map((i) => (
                <div className="journey-skeleton-card" key={i}>
                  <div className="skeleton-block" style={{ width: '55%', height: '1.1rem' }} />
                  <div className="skeleton-block" style={{ width: '100%', height: '0.9rem', marginTop: '0.8rem' }} />
                  <div className="skeleton-block" style={{ width: '40%', height: '0.75rem', marginTop: '0.8rem' }} />
                </div>
              ))}
            </div>
          ) : journeys.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <svg viewBox="0 0 24 24" width="44" height="44" fill="none" aria-hidden="true">
                  <path d="M12 21s7-7.58 7-12a7 7 0 1 0-14 0c0 4.42 7 12 7 12Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                  <circle cx="12" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </span>
              <p>
                {!hasSearched || error
                  ? 'Search for a journey to see connections.'
                  : walkInstead
                    ? `These are close together: about ${walkInstead.minutes} min on foot (${walkInstead.metres} m).`
                    : 'No connections found for this search.'}
              </p>
            </div>
          ) : (
            <>
              {canEarlier && (
                <button type="button" className="icon-btn plan-page-btn" onClick={() => loadPage('before')} disabled={!!paging}>
                  {paging === 'before' ? 'Loading…' : '↑ Earlier connections'}
                </button>
              )}
              <div className="plan-results-list">
                {journeys.map((journey, i) => (
                  <JourneyResult
                    key={journeyKey(journey)}
                    journey={journey}
                    index={i}
                    selected={i === selected}
                    expanded={expanded.has(i)}
                    now={now}
                    onSelect={onSelect}
                    onHover={onHover}
                    onToggleExpand={onToggleExpand}
                  />
                ))}
              </div>
              {canLater && (
                <button type="button" className="icon-btn plan-page-btn" onClick={() => loadPage('after')} disabled={!!paging}>
                  {paging === 'after' ? 'Loading…' : '↓ Later connections'}
                </button>
              )}
              {pageError && <p className="plan-message" role="alert">{pageError}</p>}
            </>
          )}
        </div>
      </section>

      <section className="plan-map" aria-label="Map of the selected journey">
        <Suspense fallback={<div className="plan-map-loading">Loading map…</div>}>
          <JourneyMap journey={shown} from={selectedFrom} to={selectedTo} onPick={pickOnMap} />
        </Suspense>
        <button
          type="button"
          className="map-overlay plan-map-toggle"
          onClick={() => setMapLarge((v) => !v)}
          aria-pressed={mapLarge}
        >
          {mapLarge ? 'Smaller map' : 'Larger map'}
        </button>
        {!shown && (
          <p className="map-overlay plan-map-hint">Tap or click the map to set a start or destination</p>
        )}
        {shown && (
          <div className="map-overlay plan-map-legend" aria-hidden="true">
            <span><i className="legend-dot legend-origin" /> Start</span>
            <span><i className="legend-dot legend-transfer" /> Change</span>
            <span><i className="legend-dot legend-destination" /> End</span>
          </div>
        )}
      </section>
    </motion.div>
  );
}
