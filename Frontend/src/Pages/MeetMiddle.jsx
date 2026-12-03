import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleMarker, Marker, Pane, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import BaseMap, { FitBounds, InvalidateOnResize } from '../Components/map/BaseMap';
import PlacePicker from '../Components/discovery/PlacePicker';
import SegmentedToggle from '../Components/ui/SegmentedToggle';
import { getReachable } from '../apis/api';
import { useRegion } from '../context/useRegion';
import { placesFor, neighbourhoodsFor } from '../data/cityContent';
import { meetingSpots } from '../utils/meet';
import { toDatetimeLocalValue, fromDatetimeLocalValue } from '../utils/transportUtils';
import { timeLabel } from '../utils/regions';
import '../css/Discovery.css';

const COLOR_A = '#ffb302';
const COLOR_B = '#60a5fa';

const pin = (cls, label = '') =>
  L.divIcon({ className: '', html: `<span class="meet-pin ${cls}">${label}</span>`, iconSize: [0, 0] });
const PIN_A = pin('meet-pin-a', 'You');
const PIN_B = pin('meet-pin-b', 'Friend');

/**
 * Meet in the Middle: two starting points, one fair place to meet. Two
 * travel-time lookups (one per person) are combined; the city's fun places
 * and every stop both people reach directly are ranked by the longer of the
 * two trips, with a penalty for making one person travel much further.
 */
export default function MeetMiddle() {
  const { city } = useRegion();
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [max, setMax] = useState('45');
  const [when, setWhen] = useState(() => new Date().toISOString());
  const [state, setState] = useState({ status: 'idle', data: null, error: '' });
  const [active, setActive] = useState(0);

  const find = async () => {
    if (!a || !b) return;
    setState({ status: 'loading', data: null, error: '' });
    setActive(0);
    try {
      const [ra, rb] = await Promise.all([
        getReachable({ latitude: a.lat, longitude: a.lon, maxDuration: Number(max), when }),
        getReachable({ latitude: b.lat, longitude: b.lon, maxDuration: Number(max), when }),
      ]);
      setState({ status: 'done', data: { a: ra.stops, b: rb.stops }, error: '' });
    } catch (e) {
      setState({
        status: 'error',
        data: null,
        error: e?.status === 429 ? 'Too many searches in a minute — try again shortly.' : 'Could not work out travel times right now.',
      });
    }
  };

  const spots = useMemo(
    () => (state.data ? meetingSpots(state.data.a, state.data.b, placesFor(city.id), { areas: neighbourhoodsFor(city.id) }) : []),
    [state.data, city.id]
  );

  const bounds = useMemo(() => {
    const pts = [];
    if (a) pts.push([a.lat, a.lon]);
    if (b) pts.push([b.lat, b.lon]);
    spots.forEach((s) => pts.push([s.lat, s.lon]));
    return pts.length ? pts : null;
  }, [a, b, spots]);

  const q = (o) => new URLSearchParams(o).toString();
  const longer = { 30: '45', 45: '60' }[max];

  return (
    <div className="discover-page container-xl">
      <header className="discover-head">
        <span className="section-eyebrow">Meet in the Middle · {city.name}</span>
        <h1 className="discover-title">Somewhere fair for both of you.</h1>
        <p className="discover-lead">
          Two starting points, one place to meet — ranked so nobody gets stuck with the long trip.
        </p>
      </header>

      <div className="discover-split">
        <div className="d-flex flex-column gap-3">
          <section className="discover-card" aria-label="Who is meeting">
            <PlacePicker label="You're at" value={a} onChange={setA} idPrefix="meet-a" />
            <PlacePicker label="Your friend is at" value={b} onChange={setB} idPrefix="meet-b" />
            <div>
              <label className="discover-label" htmlFor="meet-when">Leaving at ({timeLabel(city)})</label>
              <input
                id="meet-when"
                className="form-control"
                type="datetime-local"
                value={toDatetimeLocalValue(when)}
                onChange={(e) => {
                  const iso = fromDatetimeLocalValue(e.target.value);
                  if (iso) setWhen(iso);
                }}
              />
            </div>
            <div className="discover-row">
              <span className="discover-label">Each travels up to</span>
              <SegmentedToggle
                label="Longest trip for either person"
                value={max}
                onChange={setMax}
                options={['30', '45', '60'].map((m) => ({ value: m, label: `${m} min` }))}
              />
            </div>
            <button type="button" className="spin-btn" onClick={find} disabled={!a || !b || state.status === 'loading'}>
              {state.status === 'loading' ? 'Finding the middle…' : 'Find a meeting spot'}
            </button>
            {(!a || !b) && <p className="discover-hint">Pick a starting station for both of you.</p>}
            {state.error && <p className="discover-message" role="alert">{state.error}</p>}
          </section>

          <div aria-live="polite">
            {state.status === 'done' && spots.length === 0 && (
              <p className="discover-message">
                Nowhere works for both of you within {max} min each at that time
                {longer ? ` — try ${longer} min, or another time.` : ' — try another time; service may be thin.'}
              </p>
            )}
            {spots.length > 0 && (
              <ol className="rank-list" aria-label="Suggested meeting spots">
                {spots.map((s, i) => (
                  <li key={`${s.name}-${i}`}>
                    <div className={`rank-item${i === active ? ' rank-item-active' : ''}`} onClick={() => setActive(i)}>
                      <span className="rank-num">{i + 1}</span>
                      <span>
                        <button type="button" className="rank-name rank-name-btn" aria-pressed={i === active} onClick={() => setActive(i)}>
                          {s.name}
                        </button>
                        <span className="rank-sub">{s.about}</span>
                        <span className="rank-links">
                          <Link className="icon-btn" to={`/plan?${q({ from: a.id, fromName: a.name, to: s.a.stop.id, toName: s.a.stop.name })}`}>Plan for me</Link>
                          <Link className="icon-btn" to={`/plan?${q({ from: b.id, fromName: b.name, to: s.b.stop.id, toName: s.b.stop.name })}`}>Plan for my friend</Link>
                        </span>
                      </span>
                      <span className="rank-meta">
                        <span style={{ color: COLOR_A }}>You {s.a.minutes}′</span>
                        <br />
                        <span style={{ color: COLOR_B }}>Friend {s.b.minutes}′</span>
                        <br />
                        <span className={`leg-status-${s.fairness.tone}`}>{s.fairness.label}</span>
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="discover-map">
          <BaseMap center={city.center} zoom={12} label="Map of both starting points and the suggested meeting spots" preferCanvas>
            <InvalidateOnResize />
            <FitBounds bounds={bounds} padding={50} maxZoom={15} />
            {state.data && (
              <Pane name="meet-reach" style={{ zIndex: 420 }}>
                {state.data.a.map((s, i) => (
                  <CircleMarker key={`a${i}`} center={[s.latitude, s.longitude]} radius={2.5} pathOptions={{ stroke: false, fillColor: COLOR_A, fillOpacity: 0.35 }} interactive={false} />
                ))}
                {state.data.b.map((s, i) => (
                  <CircleMarker key={`b${i}`} center={[s.latitude, s.longitude]} radius={2.5} pathOptions={{ stroke: false, fillColor: COLOR_B, fillOpacity: 0.35 }} interactive={false} />
                ))}
              </Pane>
            )}
            {spots.map((s, i) => (
              <Marker
                key={`spot-${i}`}
                position={[s.lat, s.lon]}
                icon={pin(`meet-pin-spot${i === active ? ' meet-pin-active' : ''}`, String(i + 1))}
                eventHandlers={{ click: () => setActive(i) }}
              >
                <Tooltip direction="top" offset={[0, -14]}>{s.name} · you {s.a.minutes}′ · friend {s.b.minutes}′</Tooltip>
              </Marker>
            ))}
            {a && <Marker position={[a.lat, a.lon]} icon={PIN_A} />}
            {b && <Marker position={[b.lat, b.lon]} icon={PIN_B} />}
          </BaseMap>
          {state.data && (
            <div className="map-overlay discover-legend" aria-hidden="true">
              <span><i style={{ background: COLOR_A }} /> You can reach</span>
              <span><i style={{ background: COLOR_B }} /> Friend can reach</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
