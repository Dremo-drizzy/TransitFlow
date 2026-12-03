import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatTime, getDepartureStatus, displayTime, shortPlatform } from '../../utils/transportUtils';
import { groupByLine, sectionsByMode } from '../../utils/lineGroups';
import { modeColor, withAlpha } from '../../utils/modes';
import { countdownParts } from '../../utils/time';
import LinePill from '../ui/LinePill';
import { useRegion } from '../../context/useRegion';
import '../../css/LineCards.css';

function NextTime({ dep, now, primary }) {
  const status = getDepartureStatus(dep.plannedWhen, dep.when, dep.cancelled);
  const shown = displayTime(dep.plannedWhen, dep.when, dep.cancelled);
  const cd = countdownParts(shown.time, now);
  const label = `${formatTime(shown.time)}${shown.changed ? `, planned ${formatTime(shown.planned)}` : ''}, ${status.text.toLowerCase()}`;
  const content = (
    <>
      <span className={`lc-time${status.cancelled ? ' lc-time-cancelled' : ''}`}>{formatTime(shown.time)}</span>
      {shown.changed && <span className="lc-planned">{formatTime(shown.planned)}</span>}
      {primary ? (
        <span className={`lc-countdown lc-countdown-${cd?.tone ?? 'later'}`}>
          {status.cancelled ? 'cancelled' : cd && cd.mins <= 0 ? 'now' : cd?.text.replace(/^in /, '')}
        </span>
      ) : (
        <span className={`lc-dot leg-status-${status.tone}`} aria-hidden="true">●</span>
      )}
    </>
  );
  const className = `lc-next${primary ? ' lc-next-primary' : ''}`;
  return dep.tripId ? (
    <Link to={`/trip/${encodeURIComponent(dep.tripId)}`} className={className} aria-label={`${label} — open live trip`}>
      {content}
    </Link>
  ) : (
    <span className={className} aria-label={label}>{content}</span>
  );
}

function LineCard({ group, now }) {
  const color = modeColor(group.product);
  const first = group.departures[0];
  const status = getDepartureStatus(first.plannedWhen, first.when, first.cancelled);
  const platform = shortPlatform(first.platform);
  const platformChanged = first.plannedPlatform != null && first.platform != null && first.plannedPlatform !== first.platform;
  return (
    <li className="lc-card" style={{ '--lc-color': color, '--lc-tint': withAlpha(color, 0.07) }}>
      <div className="lc-head">
        <LinePill product={group.product} name={group.name} size="lg" />
        <div className="lc-dir">
          <span className="lc-dir-label">towards</span>
          <span className="lc-dir-name">{group.direction || '—'}</span>
        </div>
        {platform && (
          <span className={`lc-platform${platformChanged ? ' lc-platform-changed' : ''}`} title={platformChanged ? `Platform changed from ${first.plannedPlatform}` : undefined}>
            <span className="lc-platform-label">Pl.</span>
            {platform}
          </span>
        )}
      </div>
      <div className="lc-times">
        {group.departures.map((dep, i) => (
          <NextTime key={`${dep.tripId}-${dep.plannedWhen}`} dep={dep} now={now} primary={i === 0} />
        ))}
      </div>
      <div className={`lc-status leg-status-${status.tone}`}>{status.text}</div>
    </li>
  );
}

/**
 * The "By line" view of a station board: one card per line and direction,
 * under a heading per mode, each showing its next three departures with a
 * countdown on the first. The same data as the split-flap board, arranged
 * for "when is my bus?" rather than "what leaves next?".
 */
function LineCards({ departures, now }) {
  const { region } = useRegion();
  const sections = useMemo(() => sectionsByMode(groupByLine(departures), region.id), [departures, region.id]);
  return (
    <div className="line-cards">
      {sections.map((section) => (
        <section key={section.product ?? 'other'} className="lc-section" aria-label={section.title}>
          <h2 className="lc-section-title" style={{ '--lc-color': modeColor(section.product) }}>
            <span className="lc-section-dot" aria-hidden="true" />
            {section.title}
            <span className="lc-section-count">{section.groups.length}</span>
          </h2>
          <ul className="lc-grid">
            {section.groups.map((g) => (
              <LineCard key={g.key} group={g} now={now} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default memo(LineCards);
