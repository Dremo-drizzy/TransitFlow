import { useCallback, useMemo, useState } from 'react';
import { DEFAULT_REGION, REGIONS, regionById, cityById } from '../utils/regions';
import { setDisplayTimezone } from '../utils/transportUtils';
import { RegionContext } from './useRegion';

const STORAGE_KEY = 'tf.region.v1';

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved && REGIONS[saved.region]) {
      return { region: saved.region, city: cityById(saved.region, saved.city).id };
    }
  } catch {
    // Storage can be missing or blocked; the default is fine.
  }
  return { region: DEFAULT_REGION, city: regionById(DEFAULT_REGION).cities[0].id };
}

function save(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Not remembered across visits; it still switches now.
  }
  return next;
}

/**
 * The active country and city. Everything local hangs off it: which
 * stations the search prefers, where maps open, what the home board shows,
 * and the timezone every time is displayed in. Remembered in the browser;
 * Canada (Halifax) on a first visit.
 */
export function RegionProvider({ children, initial }) {
  const [state, setState] = useState(() => initial ?? load());

  const region = regionById(state.region);
  const city = cityById(state.region, state.city);
  // Set during render, not in an effect: the first paint of every child
  // must already format times in this city's zone.
  setDisplayTimezone(city.tz);

  const setRegion = useCallback((id) => {
    const r = regionById(id);
    setState(save({ region: r.id, city: r.cities[0].id }));
  }, []);
  const setCity = useCallback((id) => {
    setState((prev) => save({ region: prev.region, city: cityById(prev.region, id).id }));
  }, []);

  const value = useMemo(() => ({ region, city, setRegion, setCity }), [region, city, setRegion, setCity]);
  return <RegionContext.Provider value={value}>{children}</RegionContext.Provider>;
}
