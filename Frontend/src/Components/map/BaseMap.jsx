import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { TILE_URL, TILE_ATTRIBUTION, GERMANY_CENTER, GERMANY_ZOOM } from '../../utils/mapConfig';
import '../../css/BaseMap.css';

/**
 * The one map shell every map in the app uses — the trip page, the journey
 * planner, Explore and the travel-time map — so tiles, the dark treatment,
 * attribution and controls are styled once. Leaflet is only imported by
 * route-level chunks that are lazy-loaded, never by the home page.
 */
export default function BaseMap({
  center = GERMANY_CENTER,
  zoom = GERMANY_ZOOM,
  className = '',
  scrollWheelZoom = true,
  label = 'Map',
  children,
  ...rest
}) {
  return (
    <div className={`tf-map ${className}`} role="region" aria-label={label}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={scrollWheelZoom} {...rest}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        {children}
      </MapContainer>
    </div>
  );
}

// MapContainer reads center/zoom once at mount and ignores them after — the
// only way to move the view later is useMap() from a child.
export function FitBounds({ bounds, padding = 32, maxZoom = 16 }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 1) map.fitBounds(bounds, { padding: [padding, padding], maxZoom });
    else if (bounds && bounds.length === 1) map.setView(bounds[0], Math.min(maxZoom, 14));
  }, [map, bounds, padding, maxZoom]);
  return null;
}

// A map inside a layout that changes size (a sheet opening, a sidebar
// collapsing) needs telling, or its tiles stay cut off at the old size.
export function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}
