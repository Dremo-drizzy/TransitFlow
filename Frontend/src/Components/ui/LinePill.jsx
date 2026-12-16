import { modeOf, modeName, withAlpha } from '../../utils/modes';
import { useRegion } from '../../context/useRegion';
import '../../css/ui.css';

/**
 * A line name ("ICE 691", "S7", "M41") on its mode's colour. Colour is never
 * the only signal: the line name itself says what it is, and the mode name
 * is exposed to screen readers.
 */
export default function LinePill({ product, name, size = 'md', className = '' }) {
  const mode = modeOf(product);
  const { region } = useRegion();
  const label = name || mode.label || '?';
  return (
    <span
      className={`line-pill line-pill-${size} ${className}`}
      style={{
        color: mode.color,
        borderColor: withAlpha(mode.color, 0.55),
        background: withAlpha(mode.color, 0.12),
      }}
    >
      {product === 'walk' && <WalkIcon />}
      <span>{label}</span>
      {mode.name && product !== 'walk' && <span className="visually-hidden"> ({modeName(product, region.id)})</span>}
    </span>
  );
}

export function WalkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="none">
      <circle cx="13" cy="4" r="2" fill="currentColor" />
      <path d="M10 22l2-7 3 3v6M7 12l3-4h4l3 4M12 8l-1 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
