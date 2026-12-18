import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CircleMarker, Marker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import L from 'leaflet';
import BaseMap from '../Components/map/BaseMap';
import StationAutocomplete from '../Components/StationAutocomplete';
import ModeFilterChips from '../Components/ui/ModeFilterChips';
import StopCard from '../Components/explore/StopCard';
import { getNearbyStops } from '../apis/api';
import { PRODUCT_FILTERS } from '../utils/transportUtils';
import { modeColor } from '../utils/modes';
import { toggleInSet } from '../utils/sets';
import { requestBbox, byDistance, formatDistance, stopMatches, markerStyle, MIN_STOPS_ZOOM } from '../utils/explore';
import { coordsOf } from '../utils/stations';
import { useRegion } from '../context/useRegion';
import '../css/Explore.css';


const YOU_ICON = L.divIcon({ className: '', html: '<span class="tf-you"></span>', iconSize: [0, 0] });

function readView(params, fallback) {
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  const zoom = Number(params.get('z'));
  if (Number.isFinite(lat) && Number.isFinite(lon) && params.get('lat') && params.get('lon')) {
    return { lat, lon, zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : 15 };
  }
  return fallback;
}

// Reports the view after every pan/zoom has settled, debounced, so a drag
// across the city asks the backend once at the end, not for every frame.
function ViewWatcher({ onView }) {
  const map = useMap();
  useEffect(() => {
    let t;
    const emit = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const b = map.getBounds();
        const c = map.getCenter();
        onView({
          zoom: map.getZoom(),
          center: { lat: c.lat, lon: c.lng },
          bounds: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
        });
      }, 350);
    };
    emit();
    map.on('moveend', emit);
    return () => {
      clearTimeout(t);
      map.off('moveend', emit);
    };
  }, [map, onView]);
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lon], target.zoom ?? 16, { duration: 0.9 });
  }, [map, target]);
  return null;
}

function ClearOnMapClick({ onClear }) {
  useMapEvents({ click: onClear });
  return null;
}

/**
 * Explore: pan anywhere and the stops there appear, coloured by the biggest
 * mode each serves. Pick one for its next departures and onward actions.
 * The list in the side panel is the map's text equivalent — every stop on
 * the map is reachable from it by keyboard.
 */
export default function Explore() {
  const [params, setParams] = useSearchParams();
  // Read once: the map owns its view after mount.
  const { city } = useRegion();
  const [initial] = useState(() => readView(params, { lat: city.center[0], lon: city.center[1], zoom: city.zoom }));
  const [view, setView] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [you, setYou] = useState(null);
  const [locError, setLocError] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [activeChips, setActiveChips] = useState(() => new Set());

  const onView = useCallback(
    (v) => {
      setView(v);
      // Keep the view in the URL (replacing, not pushing history), so a
      // link opens the same place.
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('lat', v.center.lat.toFixed(5));
          next.set('lon', v.center.lon.toFixed(5));
          next.set('z', String(v.zoom));
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const zoomedIn = (view?.zoom ?? 0) >= MIN_STOPS_ZOOM;
  const bbox = useMemo(() => (view && zoomedIn ? requestBbox(view.bounds) : null), [view, zoomedIn]);

  const { data: stops = [], isFetching, error } = useQuery({
    queryKey: ['nearby-stops', bbox],
    queryFn: () => getNearbyStops(bbox),
    enabled: !!bbox,
    staleTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  const activeKeys = useMemo(
    () => new Set(PRODUCT_FILTERS.filter((c) => activeChips.has(c.id)).flatMap((c) => c.keys)),
    [activeChips]
  );
  const visible = useMemo(() => (zoomedIn ? stops.filter((s) => stopMatches(s, activeKeys)) : []), [stops, activeKeys, zoomedIn]);
  const nearest = useMemo(() => (view ? byDistance(visible, view.center).slice(0, 25) : []), [visible, view]);
  const selected = visible.find((s) => s.id === selectedId) ?? stops.find((s) => s.id === selectedId) ?? null;
  const selectedDistance = selected && view ? byDistance([selected], view.center)[0].distance : null;

  const locate = () => {
    if (!navigator.geolocation) {
      setLocError('Location is not available in this browser.');
      return;
    }
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setYou(p);
        setFlyTarget({ ...p, zoom: 16 });
      },
      () => setLocError('Could not get your location — check the browser permission.'),
      { enableHighAccuracy: false, timeout: 10_000 }
    );
  };

  const onPick = (loc) => {
    setPicked(loc);
    const c = coordsOf(loc);
    if (c) setFlyTarget({ lat: c.lat, lon: c.lon, zoom: 16 });
  };

  return (
    <div className="explore-shell">
      <aside className="explore-panel" aria-label="Explore stops">
        <header>
          <span className="section-eyebrow">Explore</span>
          <h1 className="explore-title">Stops around you</h1>
        </header>

        <div className="explore-search">
          <StationAutocomplete
            label="Jump to a place"
            placeholder="Stop, place or address"
            value={query}
            onChange={setQuery}
            selected={picked}
            onSelect={onPick}
          />
          <button type="button" className="icon-btn explore-locate" onClick={locate}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Use my location
          </button>
          {locError && <p className="form-hint-error" role="alert">{locError}</p>}
        </div>

        <ModeFilterChips active={activeChips} onToggle={(id) => setActiveChips((s) => toggleInSet(s, id))} label="Show stops served by" compact />

        {selected ? (
          <StopCard stop={selected} distance={selectedDistance} onClose={() => setSelectedId(null)} />
        ) : (
          <div className="explore-list" aria-live="polite">
            <div className="explore-list-head">
              <span>{zoomedIn ? `${visible.length} stops in view` : 'Zoom in to see stops'}</span>
              {isFetching && <span className="explore-loading">Loading…</span>}
            </div>
            {error && <p className="stop-card-muted">{error.status === 400 ? 'Zoom in a little further.' : 'Could not load stops here.'}</p>}
            <ul>
              {nearest.map((s) => (
                <li key={s.id}>
                  <button type="button" className="explore-item" onClick={() => setSelectedId(s.id)}>
                    <span className="explore-item-dot" style={{ background: modeColor(markerStyle(s).product) }} aria-hidden="true" />
                    <span className="explore-item-name">{s.name}</span>
                    <span className="explore-item-dist">{formatDistance(s.distance)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <div className="explore-map">
        <BaseMap center={[initial.lat, initial.lon]} zoom={initial.zoom} label="Map of stops" zoomControl>
          <ViewWatcher onView={onView} />
          <FlyTo target={flyTarget} />
          <ClearOnMapClick onClear={() => setSelectedId(null)} />
          {visible.map((s) => {
            const { product, radius } = markerStyle(s);
            const isSel = s.id === selectedId;
            return (
              <CircleMarker
                key={s.id}
                center={[s.latitude, s.longitude]}
                radius={isSel ? radius + 4 : radius}
                pathOptions={{
                  color: isSel ? '#ffb302' : '#08090b',
                  weight: isSel ? 3 : 1.5,
                  fillColor: modeColor(product),
                  fillOpacity: 0.95,
                }}
                eventHandlers={{
                  click: (e) => {
                    L.DomEvent.stopPropagation(e);
                    setSelectedId(s.id);
                  },
                }}
              >
                <Tooltip direction="top" offset={[0, -radius]}>{s.name}</Tooltip>
              </CircleMarker>
            );
          })}
          {you && <Marker position={[you.lat, you.lon]} icon={YOU_ICON} />}
        </BaseMap>
        {!zoomedIn && view && (
          <div className="map-overlay explore-hint" role="status">Zoom in to street level to see stops</div>
        )}
      </div>
    </div>
  );
}
