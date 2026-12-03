import { useRegion } from '../context/useRegion';
import { REGIONS } from '../utils/regions';
import '../css/RegionSwitcher.css';

/**
 * Country and city, in the navbar. Switching moves every map, search and
 * clock in the app to that place; the choice is remembered.
 */
export default function RegionSwitcher() {
  const { region, city, setRegion, setCity } = useRegion();
  return (
    <div className="region-switch">
      <div className="region-switch-countries" role="radiogroup" aria-label="Country">
        {Object.values(REGIONS).map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={r.id === region.id}
            className={`region-btn${r.id === region.id ? ' region-btn-active' : ''}`}
            onClick={() => setRegion(r.id)}
            title={r.name}
          >
            {r.short}
          </button>
        ))}
      </div>
      <label className="visually-hidden" htmlFor="region-city">City</label>
      <select id="region-city" className="region-city" value={city.id} onChange={(e) => setCity(e.target.value)}>
        {region.cities.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
    </div>
  );
}
