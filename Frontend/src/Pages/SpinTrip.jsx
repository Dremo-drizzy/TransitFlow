import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getReachable, getJourneys } from '../apis/api';
import { useRegion } from '../context/useRegion';
import { placesFor, CATEGORIES } from '../data/cityContent';
import { CATEGORY_COLORS } from '../utils/categories';
import { reachablePlaces, wheelSlices, landingRotation } from '../utils/discovery';
import { firstRideLeg } from '../utils/journey';
import { formatTime } from '../utils/transportUtils';
import { countdownParts } from '../utils/time';
import { toggleInSet } from '../utils/sets';
import { withAlpha } from '../utils/modes';
import PlacePicker from '../Components/discovery/PlacePicker';
import Wheel from '../Components/discovery/Wheel';
import SegmentedToggle from '../Components/ui/SegmentedToggle';
import LinePill from '../Components/ui/LinePill';
import '../css/Discovery.css';

const BUDGETS = ['20', '30', '45', '60'];
const SPIN_MS = 4200;

function NextDeparture({ origin, stop }) {
  const { data, isLoading } = useQuery({
    queryKey: ['spin-next', origin.id, stop.id],
    queryFn: () => getJourneys({ from: origin.id, to: stop.id, departure: new Date().toISOString(), results: 2 }),
    staleTime: 60_000,
    retry: false,
  });
  if (isLoading) return <p className="spin-next spin-next-muted">Checking the next departure…</p>;
  const leg = firstRideLeg(data?.journeys?.[0]);
  if (!leg) return <p className="spin-next spin-next-muted">Walking distance — no ride needed.</p>;
  const when = leg.departure ?? leg.plannedDeparture;
  const cd = countdownParts(when, new Date());
  return (
    <p className="spin-next">
      Next: <LinePill product={leg.line?.product} name={leg.line?.name} size="sm" /> at <strong>{formatTime(when)}</strong>
      {cd && cd.mins >= 0 && <span className="spin-next-cd"> — leave {cd.mins === 0 ? 'now' : cd.text}</span>}
    </p>
  );
}

/**
 * Spin a Trip: for when you need a break. Pick where you are and how long
 * you've got; the wheel holds only fun places you can actually reach in
 * that time by transit (one travel-time lookup), lands on one, and gives you
 * the bus to take.
 */
export default function SpinTrip() {
  const { city } = useRegion();
  const [origin, setOrigin] = useState(null);
  const [budget, setBudget] = useState('45');
  const [vibes, setVibes] = useState(() => new Set());
  const [slices, setSlices] = useState([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const seen = useRef(new Set());
  const resultRef = useRef(null);

  const request = origin ? { latitude: origin.lat, longitude: origin.lon, maxDuration: Number(budget) } : null;
  const reach = useQuery({
    queryKey: ['reachable', 'spin', request],
    queryFn: () => getReachable({ ...request, when: new Date().toISOString() }),
    enabled: false,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const places = placesFor(city.id);
  const candidates = useMemo(
    () => (reach.data ? reachablePlaces(places, reach.data.stops, Number(budget), { categories: vibes }) : []),
    [reach.data, places, budget, vibes]
  );

  const spin = async () => {
    if (!origin || spinning) return;
    setMessage('');
    setResult(null);
    let data = reach.data;
    if (!data || reach.isStale) {
      const res = await reach.refetch();
      if (res.error) {
        setMessage(res.error.status === 429 ? 'Easy there — the wheel needs a minute to cool down.' : 'Could not work out travel times right now.');
        return;
      }
      data = res.data;
    }
    const all = reachablePlaces(places, data.stops, Number(budget), { categories: vibes });
    if (all.length === 0) {
      const longer = BUDGETS.find((b) => Number(b) > Number(budget));
      setSlices([]);
      setMessage(
        vibes.size
          ? 'Nothing with that vibe is in reach — try another vibe or more time.'
          : longer
            ? `Nothing fun within ${budget} min from here — try ${longer}?`
            : 'Nothing fun is in reach from here right now. Transit may be winding down for the night.'
      );
      return;
    }
    const wheel = wheelSlices(all, seen.current);
    const index = Math.floor(Math.random() * wheel.length);
    setSlices(wheel);
    setSpinning(true);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Let the new slices paint before the wheel starts turning.
    requestAnimationFrame(() => setRotation((r) => landingRotation(r, index, wheel.length, { jitter: Math.random() - 0.5 })));
    setTimeout(() => {
      seen.current.add(wheel[index].place.name);
      setResult(wheel[index]);
      setSpinning(false);
      // On a phone the card lands below the wheel; bring it into view.
      requestAnimationFrame(() => resultRef.current?.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }));
    }, reduce ? 300 : SPIN_MS);
  };

  const q = (o) => new URLSearchParams(o).toString();
  const color = result ? CATEGORY_COLORS[result.place.category] : null;

  return (
    <div className="discover-page container-lg">
      <header className="discover-head">
        <span className="section-eyebrow">Spin a Trip · {city.name}</span>
        <h1 className="discover-title">Need a break? Spin for somewhere fun.</h1>
        <p className="discover-lead">
          Tell the wheel where you are and how long you've got. It only holds places you can actually reach by transit in
          that time — then it picks one, and tells you which bus to catch.
        </p>
      </header>

      <div className="spin-grid">
        <section className="discover-card spin-setup" aria-label="Spin settings">
          <PlacePicker label="I'm at" value={origin} onChange={(o) => { setOrigin(o); setResult(null); setSlices([]); }} />

          <div className="discover-row">
            <span className="discover-label">I have</span>
            <SegmentedToggle
              label="Time available"
              value={budget}
              onChange={(b) => { setBudget(b); setResult(null); }}
              options={BUDGETS.map((b) => ({ value: b, label: `${b} min` }))}
            />
          </div>

          <div>
            <span className="discover-label">Vibe (optional)</span>
            <div className="vibe-chips" role="group" aria-label="Kinds of place">
              {CATEGORIES.map((c) => {
                const on = vibes.has(c.id);
                const col = CATEGORY_COLORS[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`vibe-chip${on ? ' vibe-chip-on' : ''}`}
                    aria-pressed={on}
                    style={on ? { borderColor: col, color: col, background: withAlpha(col, 0.14) } : undefined}
                    onClick={() => setVibes((v) => toggleInSet(v, c.id))}
                  >
                    <span className="vibe-dot" style={{ background: col }} aria-hidden="true" />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" className="spin-btn" onClick={spin} disabled={!origin || spinning || reach.isFetching}>
            {reach.isFetching ? 'Finding places…' : spinning ? 'Spinning…' : result ? 'Spin again' : 'Spin the wheel'}
          </button>
          {!origin && <p className="discover-hint">Pick a starting station first.</p>}
          {message && <p className="discover-message" role="status">{message}</p>}
          {reach.data && !message && (
            <p className="discover-hint">
              {candidates.length} fun place{candidates.length === 1 ? '' : 's'} in reach within {budget} min.
            </p>
          )}
        </section>

        <section className="spin-stage" aria-label="The wheel">
          <Wheel slices={slices} rotation={rotation} spinning={spinning} />
          {slices.length > 0 && (
            <p className="visually-hidden">On the wheel: {slices.map((s) => s.place.name).join(', ')}.</p>
          )}

          <div aria-live="polite" ref={resultRef}>
            {result && origin && (
              <article className="spin-result" style={{ '--cat': color }}>
                <span className="spin-cat" style={{ color, borderColor: color, background: withAlpha(color, 0.12) }}>
                  {CATEGORIES.find((c) => c.id === result.place.category)?.label}
                </span>
                <h2 className="spin-name">{result.place.name}</h2>
                <p className="spin-why">{result.place.why}</p>
                <p className="spin-trip">
                  <strong>≈ {result.trip.total} min</strong> door to door
                  {result.trip.transfers != null && ` · ${result.trip.transfers === 0 ? 'no changes' : `${result.trip.transfers} change${result.trip.transfers > 1 ? 's' : ''}`}`}
                  {` · ${result.trip.walk} min walk from ${result.trip.stop.name}`}
                </p>
                <NextDeparture origin={origin} stop={result.trip.stop} />
                <div className="spin-actions">
                  <Link
                    className="icon-btn icon-btn-primary"
                    to={`/plan?${q({ from: origin.id, fromName: origin.name, to: result.trip.stop.id, toName: result.trip.stop.name })}`}
                  >
                    Take me there
                  </Link>
                  <Link className="icon-btn" to={`/explore?${q({ lat: result.place.lat, lon: result.place.lon, z: 16 })}`}>
                    See it on the map
                  </Link>
                </div>
              </article>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
