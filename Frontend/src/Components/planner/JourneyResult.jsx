import { memo } from 'react';
import { formatTime, formatDuration, displayTime, countChanges, getDepartureStatus } from '../../utils/transportUtils';
import { firstRideLeg, walkToFirstStop } from '../../utils/journey';
import { legProduct } from '../../utils/modes';
import LinePill from '../ui/LinePill';
import Countdown from '../ui/Countdown';
import TimelineBar from './TimelineBar';
import JourneyLegs from './JourneyLegs';
import '../../css/Planner.css';

/**
 * One journey in the results list. Selecting it draws it on the map; hovering
 * previews it there. Expanding shows the full itinerary. The summary row is a
 * real button, so all of this works from the keyboard.
 */
function JourneyResult({ journey, index, selected, expanded, now, onSelect, onHover, onToggleExpand }) {
  const legs = journey?.legs ?? [];
  if (!legs.length) return null;
  const first = legs[0];
  const last = legs[legs.length - 1];
  const start = displayTime(first.plannedDeparture, first.departure, first.cancelled);
  const end = displayTime(last.plannedArrival, last.arrival, last.cancelled);
  const changes = countChanges(legs);
  const ride = firstRideLeg(journey);
  const rideStatus = getDepartureStatus(ride?.plannedDeparture, ride?.departure, ride?.cancelled);
  const anyCancelled = legs.some((l) => l.cancelled);
  const riding = legs.filter((l) => !l.walking);
  const walk = walkToFirstStop(journey);
  const detailsId = `journey-details-${index}`;

  return (
    <article
      className={`jr${selected ? ' jr-selected' : ''}${anyCancelled ? ' jr-cancelled' : ''}`}
      style={{ animationDelay: `${Math.min(index, 6) * 0.05}s` }}
      onMouseEnter={() => onHover(index)}
      onMouseLeave={() => onHover(null)}
    >
      <button
        type="button"
        className="jr-summary"
        onClick={() => onSelect(index)}
        onFocus={() => onHover(index)}
        onBlur={() => onHover(null)}
        aria-pressed={selected}
        aria-label={`${formatTime(start.time)} to ${formatTime(end.time)}, ${formatDuration(journey.duration)}, ${
          changes === 0 ? 'direct' : `${changes} change${changes > 1 ? 's' : ''}`
        }, via ${riding.map((l) => l.line?.name).filter(Boolean).join(', ')}${
          walk ? `, walk to ${walk.stop}` : ''
        }. Show on map.`}
      >
        <span className="jr-row">
          <span className="jr-times">
            <span className="jr-time">{formatTime(start.time)}</span>
            {start.changed && <span className="jr-planned">{formatTime(start.planned)}</span>}
            <span className="jr-arrow" aria-hidden="true">→</span>
            <span className="jr-time">{formatTime(end.time)}</span>
            {end.changed && <span className="jr-planned">{formatTime(end.planned)}</span>}
          </span>
          <span className="jr-meta">
            <span className="jr-duration">{formatDuration(journey.duration)}</span>
            <span className="jr-changes">
              {changes === 0 ? 'Direct' : `${changes} change${changes > 1 ? 's' : ''}`}
            </span>
          </span>
        </span>

        <TimelineBar journey={journey} />

        {walk && (
          <span className="jr-walk">
            Walk {walk.minutes != null ? `${walk.minutes} min ` : ''}to {walk.stop}
          </span>
        )}

        <span className="jr-row jr-row-bottom">
          <span className="jr-lines">
            {legs.map((leg, i) =>
              leg.walking ? null : (
                <LinePill key={i} product={legProduct(leg)} name={leg.line?.name} size="sm" />
              )
            )}
          </span>
          <span className="jr-status">
            {anyCancelled ? (
              <span className="leg-status-red jr-flag">CANCELLED LEG</span>
            ) : (
              <span className={`leg-status-${rideStatus.tone} jr-flag`}>{rideStatus.text}</span>
            )}
            <Countdown target={ride?.departure ?? ride?.plannedDeparture} now={now} prefix="Leaves" />
          </span>
        </span>
      </button>

      <button
        type="button"
        className="jr-expand"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => onToggleExpand(index)}
      >
        {expanded ? 'Hide details' : 'Details'}
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" className={expanded ? 'jr-chev-up' : ''}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>

      {expanded && (
        <div className="jr-details" id={detailsId}>
          <JourneyLegs journey={journey} />
        </div>
      )}
    </article>
  );
}

export default memo(JourneyResult);
