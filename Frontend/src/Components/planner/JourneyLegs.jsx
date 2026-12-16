import { Link } from 'react-router-dom';
import { formatTime, getDepartureStatus, displayTime, formatDuration } from '../../utils/transportUtils';
import { legProduct, modeColor } from '../../utils/modes';
import LinePill from '../ui/LinePill';
import '../../css/Planner.css';

function PlannedTime({ value }) {
  return (
    <span className="itin-planned">
      <span className="visually-hidden">planned </span>
      {formatTime(value)}
    </span>
  );
}

const minutesBetween = (a, b) => {
  const ms = Date.parse(b) - Date.parse(a);
  return Number.isNaN(ms) ? null : Math.round(ms / 60_000);
};

/**
 * A journey's legs as an itinerary: a time column, a rail in each leg's mode
 * colour (dotted for walking), and the leg's line, direction, stops and
 * platforms. A riding leg links to its live trip page.
 */
export default function JourneyLegs({ journey }) {
  const legs = journey?.legs ?? [];
  return (
    <ol className="itin">
      {legs.map((leg, i) => {
        const product = legProduct(leg);
        const color = modeColor(product);
        const start = displayTime(leg.plannedDeparture, leg.departure, leg.cancelled);
        const end = displayTime(leg.plannedArrival, leg.arrival, leg.cancelled);

        if (leg.walking) {
          const mins = minutesBetween(leg.departure ?? leg.plannedDeparture, leg.arrival ?? leg.plannedArrival);
          return (
            <li className="itin-leg itin-leg-walk" key={i}>
              <div className="itin-time">{formatTime(start.time)}</div>
              <div className="itin-rail itin-rail-walk" style={{ color }} aria-hidden="true" />
              <div className="itin-body">
                <div className="itin-walk-text">
                  <LinePill product="walk" name={mins != null ? `${mins} min` : 'Walk'} size="sm" />
                  <span>
                    {leg.origin?.name === leg.destination?.name
                      ? `Change at ${leg.destination?.name}`
                      : `Walk to ${leg.destination?.name}`}
                  </span>
                </div>
              </div>
            </li>
          );
        }

        const status = getDepartureStatus(leg.plannedDeparture, leg.departure, leg.cancelled);
        const legMins = minutesBetween(start.time, end.time);
        const body = (
          <>
            <div className="itin-head">
              <LinePill product={product} name={leg.line?.name} />
              {leg.direction && <span className="itin-direction">→ {leg.direction}</span>}
              <span className={`itin-status leg-status-${status.tone}`}>{status.text}</span>
            </div>
            <div className="itin-stop">
              <span className="itin-stop-name">{leg.origin?.name}</span>
              {leg.departurePlatform && <span className="itin-platform">Pl. {leg.departurePlatform}</span>}
            </div>
            <div className="itin-ride">
              {legMins != null && `${formatDuration(legMins * 60)} ride`}
              {Array.isArray(leg.stopovers) && leg.stopovers.length > 2 && ` · ${leg.stopovers.length - 2} stops`}
            </div>
            <div className="itin-stop">
              <span className="itin-stop-name">{leg.destination?.name}</span>
              {leg.arrivalPlatform && <span className="itin-platform">Pl. {leg.arrivalPlatform}</span>}
            </div>
          </>
        );

        return (
          <li className={`itin-leg${status.cancelled ? ' itin-leg-cancelled' : ''}`} key={i}>
            <div className="itin-time">
              <span className="itin-time-main">{formatTime(start.time)}</span>
              {start.changed && <PlannedTime value={start.planned} />}
              <span className="itin-time-end">{formatTime(end.time)}</span>
              {end.changed && <PlannedTime value={end.planned} />}
            </div>
            <div className="itin-rail" style={{ background: color }} aria-hidden="true" />
            {leg.tripId ? (
              <Link
                to={`/trip/${encodeURIComponent(leg.tripId)}`}
                className="itin-body itin-body-link"
                aria-label={`${leg.line?.name ?? 'Trip'} from ${leg.origin?.name} to ${leg.destination?.name} — open live trip`}
              >
                {body}
                <span className="itin-open" aria-hidden="true">Live trip →</span>
              </Link>
            ) : (
              <div className="itin-body">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
