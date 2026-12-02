import { PRODUCT_FILTERS } from '../../utils/transportUtils';
import { modeColor, withAlpha } from '../../utils/modes';
import '../../css/ui.css';

// Taxi is on-demand service, not something a rider filters a timetable by.
const DEFAULT_IDS = ['ice', 'ic', 'regional', 's', 'u', 'tram', 'bus', 'ferry'];

/**
 * Mode filter chips, each marked with its mode's colour. `active` is a Set of
 * chip ids; none active means "everything", as on the departures board.
 */
export default function ModeFilterChips({ active, onToggle, ids = DEFAULT_IDS, label = 'Filter by transport type', compact = false }) {
  const chips = PRODUCT_FILTERS.filter((c) => ids.includes(c.id));
  return (
    <div className={`mode-chips${compact ? ' mode-chips-compact' : ''}`} role="group" aria-label={label}>
      {chips.map((chip) => {
        const on = active.has(chip.id);
        const color = modeColor(chip.keys[0]);
        return (
          <button
            key={chip.id}
            type="button"
            className={`mode-chip${on ? ' mode-chip-active' : ''}`}
            aria-pressed={on}
            onClick={() => onToggle(chip.id)}
            style={on ? { background: withAlpha(color, 0.16), borderColor: color, color } : undefined}
          >
            <span className="mode-chip-dot" style={{ background: color }} aria-hidden="true" />
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}
