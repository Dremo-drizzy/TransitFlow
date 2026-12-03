import { PRODUCT_FILTERS } from '../../utils/transportUtils';
import { modeColor, withAlpha } from '../../utils/modes';
import { useRegion } from '../../context/useRegion';
import '../../css/ui.css';

// Taxi is on-demand service, not something a rider filters a timetable by.
const DEFAULT_IDS = ['ice', 'ic', 'regional', 's', 'u', 'tram', 'bus', 'ferry'];

// Canada has no ICE or S-Bahn; its chips use the names riders there use.
const CANADA_IDS = ['ic', 'regional', 'u', 'tram', 'bus', 'ferry'];
const CANADA_LABELS = { ic: 'Intercity', regional: 'Regional rail', u: 'Metro', tram: 'LRT' };

/**
 * Mode filter chips, each marked with its mode's colour. `active` is a Set of
 * chip ids; none active means "everything", as on the departures board.
 */
export default function ModeFilterChips({ active, onToggle, ids, label = 'Filter by transport type', compact = false }) {
  const { region } = useRegion();
  const canada = region.id === 'ca';
  const shown = ids ?? (canada ? CANADA_IDS : DEFAULT_IDS);
  const chips = PRODUCT_FILTERS.filter((c) => shown.includes(c.id)).map((c) => ({
    ...c,
    label: (canada && CANADA_LABELS[c.id]) || c.label,
  }));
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
