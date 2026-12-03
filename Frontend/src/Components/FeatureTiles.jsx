import { Link } from 'react-router-dom';
import { useRegion } from '../context/useRegion';
import '../css/FeatureTiles.css';

// Small line drawings, one per feature, in the board's amber.
const ICONS = {
  spin: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="26" r="17" stroke="currentColor" strokeWidth="2" />
      <path d="M24 26V9M24 26l14.7 8.5M24 26L9.3 34.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M19 3h10l-5 6z" fill="currentColor" />
      <circle cx="24" cy="26" r="3.5" fill="currentColor" />
    </svg>
  ),
  meet: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="8" cy="36" r="4" stroke="currentColor" strokeWidth="2" />
      <circle cx="40" cy="36" r="4" stroke="currentColor" strokeWidth="2" />
      <path d="M11 33c4-8 8-12 13-12s9 4 13 12" stroke="currentColor" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M24 9c-4 0-7 3-7 7 0 5 7 11 7 11s7-6 7-11c0-4-3-7-7-7z" fill="currentColor" />
    </svg>
  ),
  live: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M6 22L18 12l12 10v16H6z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 38v-9h8v9" stroke="currentColor" strokeWidth="2" />
      <path d="M32 30h8M36 26l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  plan: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="10" cy="36" r="4" stroke="currentColor" strokeWidth="2" />
      <rect x="34" y="8" width="8" height="8" stroke="currentColor" strokeWidth="2" />
      <path d="M13 33c8-8 4-14 12-16s6-4 9-5" stroke="currentColor" strokeWidth="2" strokeDasharray="3 4" />
    </svg>
  ),
  explore: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="14" cy="16" r="3" fill="currentColor" />
      <circle cx="30" cy="12" r="2" fill="currentColor" />
      <circle cx="36" cy="28" r="3" fill="currentColor" />
      <circle cx="20" cy="34" r="2" fill="currentColor" />
      <circle cx="24" cy="24" r="10" stroke="currentColor" strokeWidth="2" />
      <path d="M31 31l9 9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  ),
  reach: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="18" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
      <circle cx="24" cy="24" r="12" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
      <circle cx="24" cy="24" r="6" stroke="currentColor" strokeWidth="2" />
      <circle cx="24" cy="24" r="2" fill="currentColor" />
    </svg>
  ),
  display: (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="4" y="8" width="40" height="26" stroke="currentColor" strokeWidth="2" />
      <path d="M10 16h6M20 16h16M10 22h6M20 22h12M10 28h6M20 28h14" stroke="currentColor" strokeWidth="2" />
      <path d="M18 40h12M24 34v6" stroke="currentColor" strokeWidth="2" />
    </svg>
  ),
};

const DISCOVER = (city) => [
  { key: 'spin', to: '/spin', title: 'Spin a Trip', text: `Need a break? Spin a wheel of fun places in ${city} you can reach right now.` },
  { key: 'meet', to: '/meet', title: 'Meet in the Middle', text: 'Two starting points, one fair place to meet — with both routes.' },
  { key: 'live', to: '/live', title: 'Where should I live?', text: 'Pick your campus or work and see every neighbourhood by commute.' },
];

const TOOLS = [
  { key: 'plan', to: '/plan', title: 'Plan a journey', text: 'Compare connections on a map, leg by leg, with live delays.' },
  { key: 'explore', to: '/explore', title: 'Explore stops', text: 'Pan the map to find every stop near you and what leaves next.' },
  { key: 'reach', to: '/reach', title: 'Travel-time map', text: 'See how far transit takes you in 15, 30 or 60 minutes.' },
  { key: 'display', title: 'Station display', text: 'Turn any board into a full-screen split-flap station sign.', hint: 'Open from any departures board' },
];

function Tile({ f, big }) {
  const body = (
    <>
      <span className="feature-icon">{ICONS[f.key]}</span>
      <h2 className="feature-title">{f.title}</h2>
      <p className="feature-text">{f.text}</p>
      {f.hint ? <span className="feature-hint">{f.hint}</span> : <span className="feature-go" aria-hidden="true">Open →</span>}
    </>
  );
  const cls = `feature-tile${big ? ' feature-tile-big' : ''}${f.hint ? ' feature-tile-static' : ''}`;
  return f.to ? <Link to={f.to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** The home page's way into everything beyond the quick search. */
export default function FeatureTiles() {
  const { city } = useRegion();
  return (
    <>
      <section className="feature-section" aria-labelledby="discover-heading">
        <h2 id="discover-heading" className="feature-section-title">Discover {city.name}</h2>
        <div className="feature-tiles feature-tiles-3">
          {DISCOVER(city.name).map((f) => <Tile key={f.key} f={f} big />)}
        </div>
      </section>
      <section className="feature-section" aria-labelledby="tools-heading">
        <h2 id="tools-heading" className="feature-section-title">Get around</h2>
        <div className="feature-tiles">
          {TOOLS.map((f) => <Tile key={f.key} f={f} />)}
        </div>
      </section>
    </>
  );
}
