import { timelineSegments } from '../../utils/journey';
import { modeColor, withAlpha } from '../../utils/modes';
import '../../css/Planner.css';

/**
 * A journey drawn to scale: one segment per leg, sized by its duration and
 * coloured by mode, with walking dotted and waiting left as empty track.
 * Decorative for screen readers — the result's text already says the same
 * thing in words (times, lines, changes).
 */
export default function TimelineBar({ journey }) {
  const segments = timelineSegments(journey);
  if (!segments.length) return null;
  return (
    <span className="timeline-bar" aria-hidden="true">
      {segments.map((seg, i) => {
        const color = modeColor(seg.product);
        const showLabel = !seg.walking && seg.width >= 14;
        return (
          <span
            key={i}
            className={`timeline-seg${seg.walking ? ' timeline-seg-walk' : ''}`}
            style={{
              left: `${seg.left}%`,
              width: `${Math.max(seg.width, 1.2)}%`,
              ...(seg.walking
                ? { color }
                : { background: withAlpha(color, 0.22), borderColor: color, color }),
            }}
            title={`${seg.name} · ${seg.minutes} min`}
          >
            {showLabel && <span className="timeline-seg-label">{seg.name}</span>}
          </span>
        );
      })}
    </span>
  );
}
