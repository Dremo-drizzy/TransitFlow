import { useMemo, useRef, useState } from 'react';
import { Polyline, Marker, Tooltip, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import BaseMap, { FitBounds, InvalidateOnResize } from '../map/BaseMap';
import { legPath, transferPoints, journeyEnds } from '../../utils/journey';
import { legProduct, modeColor } from '../../utils/modes';
import { useRegion } from '../../context/useRegion';
import { reversePlace } from '../../apis/api';
import { placeAt } from '../../utils/places';

const pin = (kind) => L.divIcon({ className: '', html: `<span class="tf-pin tf-pin-${kind}"></span>`, iconSize: [0, 0] });
const ORIGIN_ICON = pin('origin');
const DESTINATION_ICON = pin('destination');
const TRANSFER_ICON = pin('transfer');

const placePoint = (place) => {
  const loc = place?.location ?? place;
  return typeof loc?.latitude === 'number' ? [loc.latitude, loc.longitude] : null;
};

/**
 * Click anywhere on the map to start or end a trip there. The point is named
 * after its nearest address while the popup is open; until that answers (or
 * if it can't), it is "Point on the map".
 */
function MapPicker({ onPick }) {
  const [point, setPoint] = useState(null);
  const [label, setLabel] = useState(null);
  const latest = useRef(0);

  useMapEvents({
    click(e) {
      const p = { lat: e.latlng.lat, lon: e.latlng.lng };
      const ticket = ++latest.current;
      setPoint(p);
      setLabel({ loading: true });
      reversePlace(p)
        .then((r) => ticket === latest.current && setLabel(r?.name ? { name: r.name, area: r.area } : {}))
        .catch(() => ticket === latest.current && setLabel({}));
    },
  });

  if (!point) return null;
  const name = label?.name || 'Point on the map';
  const choose = (end) => {
    const place = { ...placeAt(point, name, 'pin'), ...(label?.area ? { area: label.area } : {}) };
    setPoint(null);
    onPick(end, place);
  };

  return (
    <Popup position={[point.lat, point.lon]} eventHandlers={{ remove: () => setPoint(null) }}>
      <div className="map-pick">
        <p className="map-pick-name">{label?.loading ? 'Finding the address…' : name}</p>
        {label?.area && <p className="map-pick-area">{label.area}</p>}
        <div className="map-pick-actions">
          <button type="button" className="icon-btn icon-btn-primary" onClick={() => choose('from')}>
            Start here
          </button>
          <button type="button" className="icon-btn" onClick={() => choose('to')}>
            Go here
          </button>
        </div>
      </div>
    </Popup>
  );
}

/**
 * The journey on a map, leg by leg in mode colours: riding legs solid with a
 * dark casing so they read over any tile, walking legs dotted. With no
 * journey yet it shows the chosen stations, or the city the app is set to.
 */
export default function JourneyMap({ journey, from, to, onPick }) {
  const { city } = useRegion();
  const legs = useMemo(
    () =>
      (journey?.legs ?? []).map((leg) => ({
        path: legPath(leg),
        color: modeColor(legProduct(leg)),
        walking: !!leg.walking,
        name: leg.walking ? 'Walk' : leg.line?.name,
      })),
    [journey]
  );

  const transfers = useMemo(() => transferPoints(journey), [journey]);
  const ends = useMemo(() => {
    if (journey) return journeyEnds(journey);
    return { origin: placePoint(from), destination: placePoint(to) };
  }, [journey, from, to]);

  const bounds = useMemo(() => {
    const pts = legs.flatMap((l) => l.path);
    if (pts.length) return pts;
    return [ends.origin, ends.destination].filter(Boolean);
  }, [legs, ends]);

  return (
    <BaseMap label="Journey map" className="planner-map-inner" center={city.center} zoom={12}>
      <InvalidateOnResize />
      <FitBounds bounds={bounds} padding={48} maxZoom={15} />
      {onPick && <MapPicker onPick={onPick} />}

      {legs.map((leg, i) =>
        leg.path.length > 1 && !leg.walking ? (
          <Polyline key={`case-${i}`} positions={leg.path} pathOptions={{ color: '#08090b', weight: 8, opacity: 0.85 }} />
        ) : null
      )}
      {legs.map((leg, i) =>
        leg.path.length > 1 ? (
          <Polyline
            key={`leg-${i}`}
            positions={leg.path}
            pathOptions={
              leg.walking
                ? { color: leg.color, weight: 3, dashArray: '2 7', lineCap: 'round' }
                : { color: leg.color, weight: 4.5 }
            }
          >
            {leg.name && <Tooltip sticky>{leg.name}</Tooltip>}
          </Polyline>
        ) : null
      )}

      {transfers.map((t) => (
        <Marker key={t.position.join(',')} position={t.position} icon={TRANSFER_ICON}>
          <Tooltip direction="top" offset={[0, -6]}>Change · {t.name}</Tooltip>
        </Marker>
      ))}
      {ends.origin && <Marker position={ends.origin} icon={ORIGIN_ICON} />}
      {ends.destination && <Marker position={ends.destination} icon={DESTINATION_ICON} />}
    </BaseMap>
  );
}
