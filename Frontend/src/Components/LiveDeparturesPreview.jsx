import { useState } from 'react';
import { Card, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useDepartures } from '../hooks/useDepartures';
import { useResolvedStation } from '../hooks/useResolvedStation';
import { getUserLocation, formatTime, displayTime, departureKey, sortByShownTime } from '../utils/transportUtils';
import { getNearbyStops } from '../apis/api';
import { byDistance } from '../utils/explore';
import { useRegion } from '../context/useRegion';
import LinePill from './ui/LinePill';
import '../css/LiveDeparturesPreview.css';

const PREVIEW_ROWS = 8;
// How far around the person to look for a stop: about 1.5 km each way.
const NEAR_LAT = 0.014;
const NEAR_LON = 0.02;

export default function LiveDeparturesPreview() {
  // The city's main station, looked up by name and position, never by a
  // hard-coded id: ids differ between datasets (see utils/stations.js).
  const { city } = useRegion();
  const DEFAULT_PLACE = city.station;
  const [nearest, setNearest] = useState(null); // { station, distanceM }
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);

  // Geolocation only happens on request — a first-time visitor used to get a
  // browser permission prompt before seeing anything. The city's main
  // station renders either way. A nearest stop comes with its real id from
  // the map lookup, so it needs no name search.
  const resolved = useResolvedStation(nearest ? null : DEFAULT_PLACE);
  const station = nearest ? nearest.station : resolved.data;
  const resolving = nearest ? false : resolved.isLoading;
  const resolveFailed = nearest ? false : resolved.isError;

  const stopName = station?.name || DEFAULT_PLACE.name;
  const { data, isLoading: loadingDepartures, error } = useDepartures(station?.id, { duration: 60 });
  const isLoading = resolving || loadingDepartures;
  // A preview, not the board: a large interchange has well over a hundred
  // departures an hour, so only the next few are shown (the full board is one
  // click away).
  const departures = sortByShownTime(data?.departures).slice(0, PREVIEW_ROWS);

  // The real nearest stop, from the same map lookup Explore uses — in
  // Halifax or Berlin alike.
  const handleNearest = () => {
    setLocating(true);
    setLocationError(false);
    getUserLocation()
      .then(async ({ lat, lon }) => {
        const stops = await getNearbyStops([lat - NEAR_LAT, lon - NEAR_LON, lat + NEAR_LAT, lon + NEAR_LON]);
        const [best] = byDistance(stops, { lat, lon });
        if (!best) throw new Error('No stop nearby');
        setNearest({ station: { id: best.id, name: best.name }, distanceM: best.distance });
      })
      .catch(() => setLocationError(true))
      .finally(() => setLocating(false));
  };

  return (
    <Card className="departures-preview-card">
      <Card.Header className="d-flex justify-content-between align-items-center flex-wrap gap-2">
        <h5 className="m-0">
          Live Departures —{' '}
          {station ? (
            <Link to={`/departures/${encodeURIComponent(station.id)}?name=${encodeURIComponent(stopName)}`} className="departures-station-link">
              {stopName}
            </Link>
          ) : (
            stopName
          )}
        </h5>
        <div className="d-flex align-items-center gap-2">
          <span className="live-pill">● LIVE</span>
          <Button
            variant="outline-primary"
            size="sm"
            onClick={handleNearest}
            disabled={locating}
          >
            {locating ? 'Locating…' : 'Nearest stop'}
          </Button>
        </div>
      </Card.Header>

      {nearest && (
        <div className="px-3 pt-2">
          <p className="text-muted mb-0 small">
            Nearest stop to you: {nearest.station.name}, about {Math.max(10, Math.round(nearest.distanceM / 10) * 10)} m away.
          </p>
        </div>
      )}

      {locationError && (
        <div className="px-3 pt-2">
          <p className="text-muted mb-0 small">
            Could not find a stop near you — showing {DEFAULT_PLACE.name} instead.
          </p>
        </div>
      )}

      <div className="departures-header-row">
        <span>Time</span>
        <span>Line</span>
        <span>Destination</span>
        <span>Pl.</span>
      </div>

      {isLoading ? (
        <div className="departures-skeleton">
          {[0, 1, 2].map((i) => (
            <div className="departure-row" key={i}>
              <div className="skeleton-block skeleton-time" />
              <div className="skeleton-block skeleton-line" />
              <div className="skeleton-block skeleton-destination" />
              <div className="skeleton-block skeleton-platform" />
            </div>
          ))}
        </div>
      ) : error || resolveFailed || !station ? (
        <Card.Body>
          <p className="text-muted mb-0">Could not load departures.</p>
        </Card.Body>
      ) : departures.length === 0 ? (
        <Card.Body>
          <p className="text-muted mb-0">No departures found.</p>
        </Card.Body>
      ) : (
        departures.map((dep) => (
          <div className="departure-row" key={departureKey(dep)}>
            {/* The real time when there is one — the list is sorted by it. */}
            <div className="departure-time">{formatTime(displayTime(dep.plannedWhen, dep.when, dep.cancelled).time)}</div>
            <div className="departure-line">
              <LinePill product={dep.line?.product} name={dep.line?.name || dep.tripId} size="sm" />
            </div>
            <div className="departure-direction">{dep.direction}</div>
            <div className="departure-platform">{dep.platform || '—'}</div>
          </div>
        ))
      )}
    </Card>
  );
}
