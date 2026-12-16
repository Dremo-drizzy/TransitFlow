import { countdownParts } from '../../utils/time';
import '../../css/ui.css';

/** "in 6 min" beside a time. `now` comes from the caller's shared clock. */
export default function Countdown({ target, now, prefix = '' }) {
  const parts = countdownParts(target, now);
  if (!parts) return null;
  return (
    <span className={`countdown countdown-${parts.tone}`}>
      {parts.tone === 'soon' || parts.tone === 'now' ? <span className="countdown-dot" aria-hidden="true" /> : null}
      {prefix && parts.tone !== 'past' ? `${prefix} ` : ''}
      {parts.text}
    </span>
  );
}
