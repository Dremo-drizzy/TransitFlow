import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Circle, CircleMarker, Marker, Pane, Tooltip, useMapEvents } from 'react-leaflet';
import { useQuery } from '@tanstack/react-query';
import L from 'leaflet';
import BaseMap, { FitBounds } from '../Components/map/BaseMap';
import StationAutocomplete from '../Components/StationAutocomplete';
import SegmentedToggle from '../Components/ui/SegmentedToggle';
import ModeFilterChips from '../Components/ui/ModeFilterChips';
import { getReachable } from '../apis/api';
import { productFilterParams, toDatetimeLocalValue, fromDatetimeLocalValue } from '../utils/transportUtils';
import { isochroneBands, bandCounts, bandColor, furthest } from '../utils/isochrone';
import { formatDistance } from '../utils/explore';
import { coordsOf } from '../utils/stations';
import { toggleInSet } from '../utils/sets';
import { useRegion } from '../context/useRegion';
import { timeLabel } from '../utils/regions';
import '../css/TravelTime.css';

const ORIGIN_ICON = L.divIcon({ className: '', html: '<span class="tf-pin tf-pin-origin tt-origin-pin"></span>', iconSize: [0, 0] });

function readOrigin(params) {
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  if (!params.get('lat') || !params.get('lon') || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, name: params.get('name') || 'Selected point' };
}

function PickOnClick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lon: e.latlng.lng, name: 'Dropped pin' }) });
  return null;
}

/**
 * Travel time: how far transit gets you from one place in 15, 30, 45 or 60
 * minutes, as coloured bands on the map. Backed by Transitous's one-to-all,
 * which their usage policy counts as heavy — so it only ever runs when a
 * person asks (the Show button, or arriving from a stop's "Travel time map"
 * link), answers are cached, and the backend rate-limits it hard.
 */
export default function TravelTime() {
  const { city } = useRegion();
  const [params, setParams] = useSearchParams();
  const [origin, setOrigin] = useState(() => readOrigin(params));
  const [query, setQuery] = useState(() => readOrigin(params)?.name ?? '');
  const [picked, setPicked] = useState(null);
  const [maxDuration, setMaxDuration] = useState(() => (['30', '45', '60'].includes(params.get('max')) ? Number(params.get('max')) : 30));
  const [departure, setDeparture] = useState(() => new Date().toISOString());
  const [activeChips, setActiveChips] = useState(() => new Set());
  // What the last "Show" asked for — the query only runs for this.
  const [request, setRequest] = useState(() => {
    const o = readOrigin(params);
    return o ? { latitude: o.lat, longitude: o.lon, maxDuration } : null;
  });

  const { data, isFetching, error } = useQuery({
    queryKey: ['reachable', request],
    queryFn: () => getReachable(request),
    enabled: !!request,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const stops = useMemo(() => data?.stops ?? [], [data]);
  const shownMax = data?.maxDuration ?? request?.maxDuration ?? maxDuration;
  const bands = useMemo(() => isochroneBands(stops, shownMax), [stops, shownMax]);
  const counts = useMemo(() => bandCounts(stops, shownMax), [stops, shownMax]);
  const far = useMemo(
    () => (request ? furthest(stops, { lat: request.latitude, lon: request.longitude }, 8) : []),
    [stops, request]
  );
  const bounds = useMemo(() => {
    if (stops.length > 1) return stops.map((s) => [s.latitude, s.longitude]);
    return origin ? [[origin.lat, origin.lon]] : null;
  }, [stops, origin]);

  // A new origin is reflected in the URL so the page can be shared.
  useEffect(() => {
    if (!request) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('lat', request.latitude.toFixed(5));
        next.set('lon', request.longitude.toFixed(5));
        next.set('max', String(request.maxDuration));
        if (origin?.name) next.set('name', origin.name);
        return next;
      },
      { replace: true }
    );
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = () => {
    if (!origin) return;
    const products = productFilterParams(activeChips);
    setRequest({
      latitude: origin.lat,
      longitude: origin.lon,
      maxDuration,
      when: departure,
      ...(Object.keys(products).length ? { products } : {}),
    });
  };

  const onPickStation = (loc) => {
    setPicked(loc);
    const c = coordsOf(loc);
    if (c) setOrigin({ ...c, name: loc.name });
  };

  const onPickMap = (p) => {
    setOrigin(p);
    setQuery('');
    setPicked(null);
  };

  const rateLimited = error?.status === 429;
  const stale = request && origin && (request.latitude !== origin.lat || request.longitude !== origin.lon || request.maxDuration !== maxDuration);

  return (
    <div className="tt-shell">
      <aside className="tt-panel" aria-label="Travel time controls and results">
        <header>
          <span className="section-eyebrow">Travel time</span>
          <h1 className="tt-title">How far can you get?</h1>
          <p className="tt-lead">Pick a starting point to see everywhere transit takes you within an hour.</p>
        </header>

        <StationAutocomplete
          label="Start from"
          placeholder="Search a station — or click the map"
          value={query}
          onChange={setQuery}
          selected={picked}
          onSelect={onPickStation}
        />
        {origin && !picked && origin.name === 'Dropped pin' && (
          <p className="tt-note">Starting from the pin at {origin.lat.toFixed(4)}, {origin.lon.toFixed(4)}</p>
        )}

        <div className="tt-row">
          <span className="tt-label">Within</span>
          <SegmentedToggle
            label="Maximum travel time"
            value={String(maxDuration)}
            onChange={(v) => setMaxDuration(Number(v))}
            options={[
              { value: '30', label: '30 min' },
              { value: '45', label: '45 min' },
              { value: '60', label: '60 min' },
            ]}
          />
        </div>

        <div>
          <label className="tt-label" htmlFor="tt-when">Leaving ({timeLabel(city)})</label>
          <input
            id="tt-when"
            className="form-control"
            type="datetime-local"
            value={toDatetimeLocalValue(departure)}
            onChange={(e) => {
              const iso = fromDatetimeLocalValue(e.target.value);
              if (iso) setDeparture(iso);
            }}
          />
        </div>

        <details className="plan-options tt-options">
          <summary>Transport types</summary>
          <div className="plan-options-body">
            <ModeFilterChips active={activeChips} onToggle={(id) => setActiveChips((s) => toggleInSet(s, id))} label="Only use" compact />
          </div>
        </details>

        <button type="button" className="icon-btn icon-btn-primary tt-go" onClick={show} disabled={!origin || isFetching}>
          {isFetching ? 'Calculating…' : stale || !request ? 'Show travel times' : 'Recalculate'}
        </button>

        <div aria-live="polite">
          {rateLimited && (
            <p className="tt-error" role="alert">
              This map is rate-limited to keep the free data service healthy. Try again in a minute.
            </p>
          )}
          {error && !rateLimited && <p className="tt-error" role="alert">Could not calculate travel times here.</p>}

          {data && !error && (
            <div className="tt-results">
              <ul className="tt-legend" aria-label="Places reached per time band">
                {counts.map((b) => (
                  <li key={b.minutes}>
                    <span className="tt-swatch" style={{ background: b.color }} aria-hidden="true" />
                    <span>≤ {b.minutes} min</span>
                    <span className="tt-count">{b.count} stops</span>
                  </li>
                ))}
              </ul>

              {far.length > 0 && (
                <>
                  <span className="tt-label">Furthest you can reach</span>
                  <ol className="tt-far">
                    {far.map((s) => (
                      <li key={`${s.name}-${s.latitude}`}>
                        <span className="tt-far-time" style={{ color: bandColor(s.duration) }}>{s.duration}′</span>
                        <span className="tt-far-name">{s.name}</span>
                        <span className="tt-far-dist">{formatDistance(s.distance)}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {stops.length === 0 && <p className="tt-note">Nothing reachable in that time — try a longer limit.</p>}
            </div>
          )}
        </div>
      </aside>

      <div className={`tt-map${isFetching ? ' tt-map-busy' : ''}`}>
        <BaseMap
          center={origin ? [origin.lat, origin.lon] : city.center}
          zoom={origin ? 11 : 12}
          label="Travel time map"
          preferCanvas
        >
          <PickOnClick onPick={onPickMap} />
          <FitBounds bounds={bounds} padding={40} maxZoom={13} />
          {bands.map((band, i) => (
            <Pane key={`${band.minutes}-${request?.latitude}-${request?.longitude}`} name={`tt-band-${band.minutes}`} style={{ zIndex: 410 + i, opacity: 0.38 }}>
              {band.circles.map((c, j) => (
                <Circle
                  key={j}
                  center={[c.lat, c.lon]}
                  radius={c.radius}
                  pathOptions={{ stroke: false, fillColor: band.color, fillOpacity: 1 }}
                  interactive={false}
                />
              ))}
            </Pane>
          ))}
          <Pane name="tt-stops" style={{ zIndex: 450 }}>
            {stops.map((s, i) => (
              <CircleMarker
                key={i}
                center={[s.latitude, s.longitude]}
                radius={3}
                pathOptions={{ color: '#08090b', weight: 1, fillColor: bandColor(s.duration), fillOpacity: 1 }}
              >
                <Tooltip direction="top">{s.name} · {s.duration} min</Tooltip>
              </CircleMarker>
            ))}
          </Pane>
          {origin && <Marker position={[origin.lat, origin.lon]} icon={ORIGIN_ICON} />}
        </BaseMap>
        {!origin && <div className="map-overlay tt-hint" role="status">Click the map to drop a starting pin</div>}
        {isFetching && <div className="map-overlay tt-hint" role="status">Calculating travel times…</div>}
      </div>
    </div>
  );
}
