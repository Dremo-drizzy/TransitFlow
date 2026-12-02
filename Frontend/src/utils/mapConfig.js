// Standard OpenStreetMap raster tiles: no API key, and attribution is required
// by the OSM tile usage policy. They are light by default; BaseMap.css darkens
// only the tile pane so routes, markers and controls keep their own colours.
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Germany, whole, for a map with nothing on it yet.
export const GERMANY_CENTER = [51.16, 10.45];
export const GERMANY_ZOOM = 6;
