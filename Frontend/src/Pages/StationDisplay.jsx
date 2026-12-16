import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useDepartures } from '../hooks/useDepartures';
import { useNow } from '../hooks/useNow';
import { getDisplayTimezone, formatTime, getDepartureStatus, displayTime, shortPlatform, sortByShownTime, departureKey } from '../utils/transportUtils';
import { otherStopName } from '../utils/stations';
import FlapTime from '../Components/FlapTime';
import SplitFlap from '../Components/SplitFlap';
import LinePill from '../Components/ui/LinePill';
import '../css/StationDisplay.css';

const DEST_CHARS = 22;
const ROW_PX = 74;

// As many rows as fit the screen it's shown on, within sensible bounds.
function useRowCount() {
  const calc = () => Math.max(5, Math.min(14, Math.floor((window.innerHeight - 250) / ROW_PX)));
  const [rows, setRows] = useState(calc);
  useEffect(() => {
    const onResize = () => setRows(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return rows;
}

// The controls fade out after a few still seconds, cursor too — this is a
// screen meant to be looked at from across a room, not used.
function useIdle(ms = 3000) {
  const [idle, setIdle] = useState(false);
  const timer = useRef();
  useEffect(() => {
    const wake = () => {
      setIdle(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setIdle(true), ms);
    };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('keydown', wake);
    window.addEventListener('touchstart', wake);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('keydown', wake);
      window.removeEventListener('touchstart', wake);
    };
  }, [ms]);
  return idle;
}

function remark(dep, status, stationName) {
  if (status.cancelled) return { text: 'Cancelled', tone: 'red' };
  const platformChanged = dep.plannedPlatform != null && dep.platform != null && dep.plannedPlatform !== dep.platform;
  if (platformChanged) return { text: `Now platform ${dep.platform}`, tone: 'amber' };
  // "+5 MIN" -> "+5 min late"
  if (status.tone === 'red' || status.tone === 'amber') return { text: `${status.text.replace(' MIN', ' min')} late`, tone: status.tone };
  const from = otherStopName(dep, stationName);
  if (from) return { text: `from ${from}`, tone: 'muted' };
  if (status.tone === 'muted') return { text: 'Scheduled', tone: 'muted' };
  return { text: 'On time', tone: 'green' };
}

/**
 * A full-screen split-flap board, styled like the display hanging in a
 * station: big clock, big rows, and nothing else. It refreshes itself (the
 * same 30 s polling as the board, paused in a background tab) and can go
 * truly full screen. Rendered outside the app's navbar and footer.
 */
export default function StationDisplay() {
  const { stopId } = useParams();
  const [searchParams] = useSearchParams();
  const stationName = searchParams.get('name') || 'Departures';
  const now = useNow(1000);
  const rows = useRowCount();
  const idle = useIdle();
  const [isFull, setIsFull] = useState(false);

  const { data, isLoading, error, dataUpdatedAt } = useDepartures(stopId, { duration: 90 });

  // Departures that have already left are dropped between refreshes, so the
  // top row is always the next one out.
  const minuteKey = Math.floor(now.getTime() / 30_000);
  const departures = useMemo(() => {
    const cutoff = minuteKey * 30_000 - 60_000;
    return sortByShownTime(data?.departures)
      .filter((d) => Date.parse(displayTime(d.plannedWhen, d.when, d.cancelled).time) >= cutoff)
      .slice(0, rows);
  }, [data, rows, minuteKey]);

  useEffect(() => {
    const onChange = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const notices = useMemo(() => {
    const list = (data?.departures ?? [])
      .filter((d) => d.cancelled)
      .slice(0, 3)
      .map((d) => `${d.line?.name} to ${d.direction} at ${formatTime(d.plannedWhen)} is cancelled`);
    return [...list, 'Real-time predictions where operators provide them', 'Data: Transitous · © OpenStreetMap contributors'];
  }, [data]);

  return (
    <div className={`sd${idle ? ' sd-idle' : ''}`}>
      <header className="sd-header">
        <div className="sd-station">
          <span className="sd-eyebrow">Departures · Abfahrt</span>
          <h1 className="sd-name">{stationName}</h1>
        </div>
        <div className="sd-clock" aria-label={`Time ${formatTime(now)}`}>
          <FlapTime value={formatTime(now)} size="lg" />
          <span className="sd-date">
            {now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: getDisplayTimezone() })}
          </span>
        </div>
      </header>

      <div className="sd-cols" aria-hidden="true">
        <span>Time</span>
        <span>Line</span>
        <span>Destination</span>
        <span className="sd-col-pl">Pl.</span>
        <span>Remarks</span>
      </div>

      <ol className="sd-rows" aria-label={`Next departures from ${stationName}`}>
        {isLoading && <li className="sd-message">Loading departures…</li>}
        {error && <li className="sd-message">Departures are unavailable right now.</li>}
        {!isLoading && !error && departures.length === 0 && <li className="sd-message">No departures in the next 90 minutes.</li>}
        {departures.map((dep) => {
          const status = getDepartureStatus(dep.plannedWhen, dep.when, dep.cancelled);
          const shown = displayTime(dep.plannedWhen, dep.when, dep.cancelled);
          const r = remark(dep, status, stationName);
          const platformChanged = dep.plannedPlatform != null && dep.platform != null && dep.plannedPlatform !== dep.platform;
          return (
            <li key={departureKey(dep)} className={`sd-row${status.cancelled ? ' sd-row-cancelled' : ''}`}>
              <span className="sd-time">
                <FlapTime value={formatTime(shown.time)} size="display" tone={status.cancelled ? 'red' : 'amber'} cancelled={status.cancelled} />
              </span>
              <span className="sd-line">
                <LinePill product={dep.line?.product} name={dep.line?.name} size="lg" />
              </span>
              <span className="sd-dest">
                <SplitFlap value={(dep.direction ?? '').slice(0, DEST_CHARS)} length={DEST_CHARS} size="display" tone="text" />
                <span className="visually-hidden">{dep.direction}</span>
              </span>
              <span className="sd-pl">
                <SplitFlap
                  value={shortPlatform(dep.platform) || '-'}
                  length={2}
                  align="end"
                  size="display"
                  tone={platformChanged ? 'amber' : 'text'}
                  pulseOnChange={platformChanged}
                />
              </span>
              <span className={`sd-remark leg-status-${r.tone}`}>{r.text}</span>
            </li>
          );
        })}
      </ol>

      <footer className="sd-ticker" aria-hidden="true">
        <div className="sd-ticker-track">
          {[...notices, ...notices].map((n, i) => (
            <span key={i}>{n}</span>
          ))}
        </div>
        <span className="sd-updated">
          Updated {dataUpdatedAt ? formatTime(new Date(dataUpdatedAt)) : '--:--'}
        </span>
      </footer>

      <div className="sd-controls">
        <Link className="icon-btn" to={`/departures/${encodeURIComponent(stopId)}?${new URLSearchParams({ name: stationName })}`}>
          ← Exit display
        </Link>
        {document.fullscreenEnabled !== false && (
          <button type="button" className="icon-btn icon-btn-primary" onClick={toggleFullscreen}>
            {isFull ? 'Exit full screen' : 'Full screen'}
          </button>
        )}
      </div>
    </div>
  );
}
