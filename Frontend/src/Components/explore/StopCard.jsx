import { Link } from 'react-router-dom';
import { useDepartures } from '../../hooks/useDepartures';
import { formatTime, displayTime, getDepartureStatus, sortByShownTime, departureKey } from '../../utils/transportUtils';
import { formatDistance, walkMinutes } from '../../utils/explore';
import { modeName } from '../../utils/modes';
import { useRegion } from '../../context/useRegion';
import LinePill from '../ui/LinePill';

/**
 * The stop picked on the Explore map: what it serves, how far it is, its
 * next few departures, and where to go from it. Departures load only for
 * the one stop a person actually picked.
 */
export default function StopCard({ stop, distance, onClose }) {
  const { region } = useRegion();
  const { data, isLoading, error } = useDepartures(stop.id, { duration: 45 });
  const next = sortByShownTime(data?.departures).slice(0, 5);
  const q = (obj) => new URLSearchParams(obj).toString();

  return (
    <section className="stop-card" aria-labelledby="stop-card-title">
      <div className="stop-card-head">
        <div>
          <span className="section-eyebrow">Selected stop</span>
          <h2 id="stop-card-title" className="stop-card-name">{stop.name}</h2>
          {distance != null && (
            <span className="stop-card-dist">
              {formatDistance(distance)} from map centre · ~{walkMinutes(distance)} min walk
            </span>
          )}
        </div>
        <button type="button" className="stop-card-close" onClick={onClose} aria-label="Close stop details">×</button>
      </div>

      {stop.products?.length > 0 && (
        <div className="stop-card-modes">
          {stop.products.map((p) => (
            <LinePill key={p} product={p} name={modeName(p, region.id)} size="sm" />
          ))}
        </div>
      )}

      <div className="stop-card-actions">
        <Link className="icon-btn icon-btn-primary" to={`/departures/${encodeURIComponent(stop.id)}?${q({ name: stop.name })}`}>
          Departures
        </Link>
        <Link className="icon-btn" to={`/plan?${q({ from: stop.id, fromName: stop.name })}`}>From here</Link>
        <Link className="icon-btn" to={`/plan?${q({ to: stop.id, toName: stop.name })}`}>To here</Link>
        <Link
          className="icon-btn"
          to={`/reach?${q({ lat: stop.latitude, lon: stop.longitude, name: stop.name })}`}
        >
          Travel time map
        </Link>
      </div>

      <div className="stop-card-next">
        <span className="stop-card-label">Next departures</span>
        {isLoading && <div className="skeleton-block" style={{ height: '4.5rem' }} />}
        {error && <p className="stop-card-muted">Departures are unavailable right now.</p>}
        {!isLoading && !error && next.length === 0 && <p className="stop-card-muted">Nothing in the next 45 minutes.</p>}
        <ul className="stop-card-list">
          {next.map((dep) => {
            const shown = displayTime(dep.plannedWhen, dep.when, dep.cancelled);
            const status = getDepartureStatus(dep.plannedWhen, dep.when, dep.cancelled);
            return (
              <li key={departureKey(dep)}>
                <span className="stop-card-time">{formatTime(shown.time)}</span>
                <LinePill product={dep.line?.product} name={dep.line?.name} size="sm" />
                <span className="stop-card-dir">{dep.direction}</span>
                <span className={`stop-card-status leg-status-${status.tone}`}>{status.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
