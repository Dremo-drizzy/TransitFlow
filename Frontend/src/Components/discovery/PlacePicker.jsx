import { useState } from 'react';
import StationAutocomplete from '../StationAutocomplete';
import { getNearbyStops } from '../../apis/api';
import { getUserLocation } from '../../utils/transportUtils';
import { byDistance, formatDistance } from '../../utils/explore';
import { coordsOf } from '../../utils/stations';
import '../../css/Discovery.css';

const NEAR_LAT = 0.014;
const NEAR_LON = 0.02;

/**
 * A starting point: a stop, place or address from the search, or the stop
 * nearest the person. Either way the caller gets { id, name, lat, lon } — an
 * id for the planner, a position for the travel-time lookups.
 */
export default function PlacePicker({ label, placeholder = 'Stop, place or address', value, onChange, idPrefix }) {
  const [query, setQuery] = useState(value?.name ?? '');
  const [picked, setPicked] = useState(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState('');

  const onSelect = (loc) => {
    setPicked(loc);
    const c = coordsOf(loc);
    if (c) {
      setNote('');
      onChange({ id: loc.id, name: loc.name, lat: c.lat, lon: c.lon });
    }
  };

  const locate = () => {
    setLocating(true);
    setNote('');
    getUserLocation()
      .then(async ({ lat, lon }) => {
        const stops = await getNearbyStops([lat - NEAR_LAT, lon - NEAR_LON, lat + NEAR_LAT, lon + NEAR_LON]);
        const [best] = byDistance(stops, { lat, lon });
        if (!best) throw new Error('none');
        setQuery(best.name);
        setPicked(null);
        setNote(`Nearest stop to you, ${formatDistance(best.distance)} away.`);
        onChange({ id: best.id, name: best.name, lat: best.latitude, lon: best.longitude });
      })
      .catch(() => setNote('Could not find a stop near you — search for one instead.'))
      .finally(() => setLocating(false));
  };

  return (
    <div className="place-picker" id={idPrefix}>
      <StationAutocomplete
        label={label}
        placeholder={placeholder}
        value={query}
        onChange={(q) => {
          setQuery(q);
          if (value && q !== value.name) onChange(null);
        }}
        selected={picked}
        onSelect={onSelect}
      />
      <button type="button" className="link-btn" onClick={locate} disabled={locating}>
        {locating ? 'Finding the nearest stop…' : 'Use my location'}
      </button>
      {note && <p className="place-picker-note">{note}</p>}
    </div>
  );
}
