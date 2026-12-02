import { memo, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'react-bootstrap';
import { useDepartures } from '../hooks/useDepartures';
import { formatTime, getDepartureStatus, shortPlatform, displayTime, departureKey, sortByShownTime } from '../utils/transportUtils';
import { otherStopName } from '../utils/stations';
import FlapTime from './FlapTime';
import SplitFlap from './SplitFlap';
import LineCards from './departures/LineCards';
import LinePill from './ui/LinePill';
import '../css/DepartureBoard.css';

function SkeletonRow() {
  // No role attributes — these are placeholder blocks with no real content,
  // so exposing them as table row/cells to a screen reader would just be
  // "row, cell, cell, cell, cell, cell" announced with nothing in them.
  return (
    <div className="db-row">
      <div className="skeleton-block" style={{ width: '3.5rem' }} />
      <div className="skeleton-block" style={{ width: '3rem' }} />
      <div className="skeleton-block" style={{ width: '60%' }} />
      <div className="skeleton-block" style={{ width: '1.5rem' }} />
      <div className="skeleton-block" style={{ width: '4rem' }} />
    </div>
  );
}

function DepartureRow({ dep, stationName }) {
  const status = getDepartureStatus(dep.plannedWhen, dep.when, dep.cancelled);
  const shown = displayTime(dep.plannedWhen, dep.when, dep.cancelled);
  const fromStop = otherStopName(dep, stationName);
  const platformChanged =
    dep.plannedPlatform != null && dep.platform != null && dep.plannedPlatform !== dep.platform;

  const rowContent = (
    <>
      <div className="db-cell db-time" role="cell">
        <FlapTime
          value={formatTime(shown.time)}
          size="md"
          tone={status.cancelled ? 'red' : 'amber'}
          cancelled={status.cancelled}
        />
        {shown.changed && (
          <span className="db-planned-time">
            <span className="visually-hidden">planned </span>
            {formatTime(shown.planned)}
          </span>
        )}
      </div>
      <div className="db-cell db-line" role="cell">
        <LinePill product={dep.line?.product} name={dep.line?.name || dep.tripId} />
      </div>
      <div className="db-cell db-destination" role="cell">
        <span className="db-destination-name">{dep.direction}</span>
        {fromStop && <span className="db-from-stop">from {fromStop}</span>}
      </div>
      <div className="db-cell db-platform" role="cell">
        <SplitFlap
          value={shortPlatform(dep.platform) || '-'}
          length={2}
          align="end"
          size="md"
          tone={platformChanged ? 'amber' : dep.platform ? 'text' : 'muted'}
          pulseOnChange={platformChanged}
        />
      </div>
      <div className={`db-cell db-delay leg-status-${status.tone}`} role="cell">{status.text}</div>
    </>
  );

  const rowClassName = `db-row db-data-row${status.cancelled ? ' db-row-cancelled' : ''}`;

  if (!dep.tripId) {
    return (
      <div className={rowClassName} role="row">
        {rowContent}
      </div>
    );
  }

  // No role="row" here — that would override the Link's own link role, so
  // a screen reader would never announce it as something you can activate.
  return (
    <Link to={`/trip/${encodeURIComponent(dep.tripId)}`} className={rowClassName}>
      {rowContent}
    </Link>
  );
}

// Departures.jsx re-renders once a second for its own header clock —
// without this, that tick cascaded down and re-rendered every single row
// along with it, even though none of their data had actually changed.
// The board view shows this many rows before "Show more": a big interchange
// has ~200 departures an hour, and rendering all of them made the page over
// 13,000 px tall.
const PAGE_SIZE = 30;

function DepartureBoard({ stopId, filters = {}, stationName, view = 'board', now }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data, isLoading, error, refetch, dataUpdatedAt } = useDepartures(stopId, {
    duration: 60,
    ...filters,
  });
  const departures = useMemo(() => sortByShownTime(data?.departures), [data]);

  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (dataUpdatedAt) {
      setAnnouncement(`Departures updated. ${departures.length} upcoming.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the timestamp should trigger this, not the departures array identity
  }, [dataUpdatedAt]);

  const isRateLimited = error?.status === 429;

  if (view === 'lines' && !isLoading && !error && departures.length > 0) {
    return (
      <>
        <div className="visually-hidden" aria-live="polite">{announcement}</div>
        <LineCards departures={departures} now={now ?? new Date(dataUpdatedAt || Date.now())} />
        <p className="db-footnote">Real-time predictions aren&apos;t available from all operators.</p>
      </>
    );
  }

  const visible = departures.slice(0, limit);
  const hidden = departures.length - visible.length;

  return (
    <>
    <div className="departure-board" role="table" aria-label="Departures">
      <div className="visually-hidden" aria-live="polite">{announcement}</div>

      <div className="db-row db-header" role="row">
        <span className="db-cell db-time" role="columnheader">Time</span>
        <span className="db-cell db-line" role="columnheader">Line</span>
        <span className="db-cell db-destination" role="columnheader">Destination</span>
        <span className="db-cell db-platform" role="columnheader">Platform</span>
        <span className="db-cell db-delay" role="columnheader">Delay</span>
      </div>

      {isLoading ? (
        <div className="db-body">
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </div>
      ) : error ? (
        <div className="db-message">
          <p className="db-message-text">
            {isRateLimited
              ? 'RATE LIMITED — TOO MANY REQUESTS. TRY AGAIN SHORTLY.'
              : 'COULD NOT LOAD DEPARTURES.'}
          </p>
          <Button variant="outline-primary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : departures.length === 0 ? (
        <div className="db-message">
          <p className="db-message-text">NO DEPARTURES IN THE NEXT 60 MIN</p>
        </div>
      ) : (
        <div className="db-body" role="rowgroup">
          {visible.map((dep) => (
            <DepartureRow dep={dep} stationName={stationName} key={departureKey(dep)} />
          ))}
        </div>
      )}
    </div>
    {hidden > 0 && !isLoading && !error && (
      <button type="button" className="icon-btn db-more" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
        Show {Math.min(hidden, PAGE_SIZE)} more · {hidden} later in the next hour
      </button>
    )}
    {departures.length > 0 && !isLoading && !error && (
      <p className="db-footnote">Real-time predictions aren&apos;t available from all operators.</p>
    )}
    </>
  );
}

export default memo(DepartureBoard);
