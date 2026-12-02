import { Link } from 'react-router-dom';
import '../css/FeatureTiles.css';

// Small line drawings, one per feature, in the board's amber.
const ICONS = {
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

const FEATURES = [
  { key: 'plan', to: '/plan', title: 'Plan a journey', text: 'Compare connections on a map, leg by leg, with live delays.' },
  { key: 'explore', to: '/explore', title: 'Explore stops', text: 'Pan the map to find every stop near you and what leaves next.' },
  { key: 'reach', to: '/reach', title: 'Travel-time map', text: 'See how far transit takes you in 15, 30 or 60 minutes.' },
  {
    key: 'display',
    title: 'Station display',
    text: 'Turn any board into a full-screen split-flap station sign.',
    hint: 'Open from any departures board',
  },
];

/** The home page's way into the map-first features. */
export default function FeatureTiles() {
  return (
    <section className="feature-tiles" aria-label="Features">
      {FEATURES.map((f) =>
        f.hint ? (
          <div key={f.key} className="feature-tile feature-tile-static">
            <span className="feature-icon">{ICONS[f.key]}</span>
            <h2 className="feature-title">{f.title}</h2>
            <p className="feature-text">{f.text}</p>
            <span className="feature-hint">{f.hint}</span>
          </div>
        ) : (
          <Link key={f.key} to={f.to} className="feature-tile">
            <span className="feature-icon">{ICONS[f.key]}</span>
            <h2 className="feature-title">{f.title}</h2>
            <p className="feature-text">{f.text}</p>
            <span className="feature-go" aria-hidden="true">Open →</span>
          </Link>
        )
      )}
    </section>
  );
}
