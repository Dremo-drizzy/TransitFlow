import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Circle, CircleMarker, Marker, Pane, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import BaseMap, { FitBounds, InvalidateOnResize } from '../Components/map/BaseMap';
import PlacePicker from '../Components/discovery/PlacePicker';
import SegmentedToggle from '../Components/ui/SegmentedToggle';
import { getReachable } from '../apis/api';
import { useRegion } from '../context/useRegion';
import { neighbourhoodsFor, campusesFor } from '../data/cityContent';
import { rankNeighbourhoods, commuteColor, destinationStop, nextWeekdayMorning, COMMUTE_BANDS, NO_COMMUTE_COLOR } from '../utils/live';
import { toDatetimeLocalValue, fromDatetimeLocalValue, formatTime } from '../utils/transportUtils';
import { timeLabel } from '../utils/regions';
import '../css/Discovery.css';

const DEST_ICON = L.divIcon({ className: '', html: '<span class="live-dest">★</span>', iconSize: [0, 0] });

function defaultArrival() {
  const local = toDatetimeLocalValue(new Date().toISOString()); // "yyyy-MM-ddTHH:mm" in the city's time
  return fromDatetimeLocalValue(nextWeekdayMorning(local.slice(0, 10), Number(local.slice(11, 13))));
}

/**
 * Where should I live? Pick a campus or workplace and an arrival time; one
 * "arriving by" travel-time lookup gives the trip to it from every stop
 * within an hour, and each neighbourhood is scored by the walk to its best
 * stop plus that trip. No rents: there's no reliable free source, and
 * made-up numbers would be worse than none.
 */
export default function WhereToLive() {
  const { city } = useRegion();
  const [dest, setDest] = useState(null);
  const [arrival, setArrival] = useState(defaultArrival);
  const [maxCommute, setMaxCommute] = useState('45');
  const [direct, setDirect] = useState(false);
  const [state, setState] = useState({ status: 'idle', stops: null, error: '' });
  const [active, setActive] = useState(null);

  const campuses = campusesFor(city.id);
  const hoods = neighbourhoodsFor(city.id);

  const search = async () => {
    if (!dest) return;
    setState({ status: 'loading', stops: null, error: '' });
    setActive(null);
    try {
      const res = await getReachable({ latitude: dest.lat, longitude: dest.lon, maxDuration: 60, when: arrival, arriveBy: true });
      setState({ status: 'done', stops: res.stops, error: '' });
    } catch (e) {
      setState({
        status: 'error',
        stops: null,
        error: e?.status === 429 ? 'Too many searches in a minute — try again shortly.' : 'Could not work out commutes right now.',
      });
    }
  };

  const ranked = useMemo(
    () =>
      state.stops
        ? rankNeighbourhoods(hoods, state.stops, { maxCommute: Number(maxCommute), maxTransfers: direct ? 0 : Infinity })
        : null,
    [state.stops, hoods, maxCommute, direct]
  );
  const destStop = useMemo(() => destinationStop(state.stops), [state.stops]);
  const all = ranked ? [...ranked.ok, ...ranked.rest] : hoods.map((h) => ({ hood: h, commute: null }));

  const bounds = useMemo(() => {
    const pts = hoods.map((h) => [h.lat, h.lon]);
    if (dest) pts.push([dest.lat, dest.lon]);
    return pts;
  }, [hoods, dest]);

  const q = (o) => new URLSearchParams(o).toString();

  return (
    <div className="discover-page container-xl">
      <header className="discover-head">
        <span className="section-eyebrow">Where should I live? · {city.name}</span>
        <h1 className="discover-title">Find a neighbourhood with an easy commute.</h1>
        <p className="discover-lead">
          Pick your school or work and when you need to be there. Every neighbourhood gets its door-to-door commute by
          transit — so you can shortlist before you go flat-hunting.
        </p>
      </header>

      <div className="discover-split">
        <div className="d-flex flex-column gap-3">
          <section className="discover-card" aria-label="Your commute">
            {campuses.length > 0 && (
              <div>
                <span className="discover-label">Quick pick</span>
                <div className="vibe-chips">
                  {campuses.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      className={`vibe-chip${dest?.name === c.name ? ' vibe-chip-on live-chip-on' : ''}`}
                      aria-pressed={dest?.name === c.name}
                      onClick={() => setDest({ id: null, name: c.name, lat: c.lat, lon: c.lon })}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <PlacePicker label="Or another station near work or school" value={dest?.id ? dest : null} onChange={(d) => d && setDest(d)} />
            <div>
              <label className="discover-label" htmlFor="live-arrive">Arrive by ({timeLabel(city)})</label>
              <input
                id="live-arrive"
                className="form-control"
                type="datetime-local"
                value={toDatetimeLocalValue(arrival)}
                onChange={(e) => {
                  const iso = fromDatetimeLocalValue(e.target.value);
                  if (iso) setArrival(iso);
                }}
              />
            </div>
            <button type="button" className="spin-btn" onClick={search} disabled={!dest || state.status === 'loading'}>
              {state.status === 'loading' ? 'Working out commutes…' : 'Rank neighbourhoods'}
            </button>
            {!dest && <p className="discover-hint">Choose where you need to get to.</p>}
            {dest && state.status !== 'done' && <p className="discover-hint">Destination: {dest.name}</p>}
            {state.error && <p className="discover-message" role="alert">{state.error}</p>}
          </section>

          {ranked && (
            <section className="discover-card" aria-label="Filters">
              <div className="discover-row">
                <span className="discover-label">Longest commute</span>
                <SegmentedToggle
                  label="Longest commute"
                  value={maxCommute}
                  onChange={setMaxCommute}
                  options={['20', '30', '45', '60'].map((m) => ({ value: m, label: `${m}′` }))}
                />
              </div>
              <label className="switch-row">
                <input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />
                <span className="switch-track" aria-hidden="true" />
                No changes — one bus or train all the way
              </label>
            </section>
          )}

          <div aria-live="polite">
            {ranked && (
              <>
                <p className="discover-hint">
                  {ranked.ok.length} of {hoods.length} neighbourhoods get you to {dest.name} by {formatTime(arrival)}
                  {` within ${maxCommute} min`}{direct ? ' with no changes' : ''}.
                </p>
                <ol className="rank-list mt-2">
                  {all.map((r, i) => {
                    const ok = i < ranked.ok.length;
                    return (
                      <li key={r.hood.name}>
                        <div className={`rank-item${active === r.hood.name ? ' rank-item-active' : ''}${ok ? '' : ' rank-item-dim'}`} onClick={() => setActive(r.hood.name)}>
                          <span className="rank-num" style={{ background: commuteColor(ok ? r.commute : null) }}>{ok ? i + 1 : '–'}</span>
                          <span>
                            <button type="button" className="rank-name rank-name-btn" aria-pressed={active === r.hood.name} onClick={() => setActive(r.hood.name)}>
                              {r.hood.name}
                            </button>
                            <span className="rank-sub">{r.hood.about}</span>
                            {ok && r.stop && destStop && (
                              <span className="rank-links">
                                <Link className="icon-btn" to={`/plan?${q({ from: r.stop.id, fromName: r.stop.name, to: destStop.id, toName: destStop.name })}`}>
                                  See the route
                                </Link>
                              </span>
                            )}
                          </span>
                          <span className="rank-meta">
                            {r.commute != null ? (
                              <>
                                <span className="rank-big" style={{ color: commuteColor(r.commute) }}>{r.commute}′</span>
                                {r.transfers === 0 ? 'direct' : r.transfers != null ? `${r.transfers} change${r.transfers > 1 ? 's' : ''}` : ''}
                              </>
                            ) : (
                              <span className="rank-sub">over an hour</span>
                            )}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </div>
        </div>

        <div className="discover-map">
          <BaseMap center={city.center} zoom={12} label="Map of neighbourhoods coloured by commute time" preferCanvas>
            <InvalidateOnResize />
            <FitBounds bounds={bounds} padding={40} maxZoom={14} />
            {state.stops && (
              <Pane name="live-reach" style={{ zIndex: 410 }}>
                {state.stops.map((s, i) => (
                  <CircleMarker key={i} center={[s.latitude, s.longitude]} radius={2} pathOptions={{ stroke: false, fillColor: commuteColor(s.duration), fillOpacity: 0.45 }} interactive={false} />
                ))}
              </Pane>
            )}
            {all.map((r) => {
              const ok = ranked ? ranked.ok.includes(r) : false;
              const color = ranked ? commuteColor(ok ? r.commute : null) : '#e9e7e2';
              return (
                <Circle
                  key={r.hood.name}
                  center={[r.hood.lat, r.hood.lon]}
                  radius={active === r.hood.name ? 700 : 520}
                  pathOptions={{ color, weight: active === r.hood.name ? 3 : 1.5, fillColor: color, fillOpacity: ranked ? 0.32 : 0.08 }}
                  eventHandlers={{ click: () => setActive(r.hood.name) }}
                >
                  <Tooltip direction="top" permanent={active === r.hood.name}>
                    {r.hood.name}{r.commute != null ? ` · ${r.commute} min` : ''}
                  </Tooltip>
                </Circle>
              );
            })}
            {dest && <Marker position={[dest.lat, dest.lon]} icon={DEST_ICON} />}
          </BaseMap>
          {ranked && (
            <div className="map-overlay discover-legend" aria-hidden="true">
              {COMMUTE_BANDS.map((b) => (
                <span key={b.label}><i style={{ background: b.color }} /> {b.label}</span>
              ))}
              <span><i style={{ background: NO_COMMUTE_COLOR }} /> Over an hour</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
