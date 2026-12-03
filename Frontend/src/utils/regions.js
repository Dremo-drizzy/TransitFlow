// The countries and cities TransitFlow is set up for. Canada is the default:
// the app is built in Nova Scotia. Every city carries what the rest of the
// app needs to feel local — its timezone (times are shown in the city's own
// time), where maps open, and which board the home page shows.
//
// Default stations are found by name through the station search (see
// utils/stations.js for why ids aren't hard-coded); the names here are the
// ones the live search answers with, checked against Transitous.

export const REGIONS = {
  ca: {
    id: 'ca',
    name: 'Canada',
    short: 'CA',
    // A box around the country, for keeping station search results local.
    // Generous at the edges; the search's own ranking does the rest.
    bounds: { south: 41.6, west: -141.1, north: 83.2, east: -52.5 },
    cities: [
      { id: 'halifax', name: 'Halifax', tz: 'America/Halifax', center: [44.6476, -63.5728], zoom: 14, station: { name: 'Water St Terminal', latitude: 44.6494, longitude: -63.5727 } },
      { id: 'toronto', name: 'Toronto', tz: 'America/Toronto', center: [43.6532, -79.3832], zoom: 14, station: { name: 'Union Station', latitude: 43.6452, longitude: -79.3806 } },
      { id: 'montreal', name: 'Montréal', tz: 'America/Toronto', center: [45.5088, -73.5617], zoom: 14, station: { name: 'Berri-UQAM', latitude: 45.5148, longitude: -73.5601 } },
      { id: 'vancouver', name: 'Vancouver', tz: 'America/Vancouver', center: [49.2827, -123.1207], zoom: 14, station: { name: 'Waterfront Station', latitude: 49.2857, longitude: -123.1118 } },
    ],
  },
  de: {
    id: 'de',
    name: 'Germany',
    short: 'DE',
    bounds: { south: 47.2, west: 5.8, north: 55.1, east: 15.1 },
    cities: [
      { id: 'berlin', name: 'Berlin', tz: 'Europe/Berlin', center: [52.5200, 13.4050], zoom: 14, station: { name: 'Berlin Hbf', latitude: 52.525, longitude: 13.3692 } },
      { id: 'munich', name: 'Munich', tz: 'Europe/Berlin', center: [48.1374, 11.5755], zoom: 14, station: { name: 'München Hbf', latitude: 48.1399, longitude: 11.5575 } },
      { id: 'hamburg', name: 'Hamburg', tz: 'Europe/Berlin', center: [53.5511, 9.9937], zoom: 14, station: { name: 'Hamburg Hbf', latitude: 53.5524, longitude: 10.0075 } },
      { id: 'cologne', name: 'Cologne', tz: 'Europe/Berlin', center: [50.9375, 6.9603], zoom: 14, station: { name: 'Köln Hbf', latitude: 50.9431, longitude: 6.9581 } },
    ],
  },
};

export const DEFAULT_REGION = 'ca';
export const REGION_IDS = Object.keys(REGIONS);

export const regionById = (id) => REGIONS[id] ?? REGIONS[DEFAULT_REGION];

export function cityById(regionId, cityId) {
  const region = regionById(regionId);
  return region.cities.find((c) => c.id === cityId) ?? region.cities[0];
}

// Which country a point is in, by the boxes above; null when neither.
export function regionOfPoint(lat, lon) {
  for (const r of Object.values(REGIONS)) {
    const b = r.bounds;
    if (lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east) return r.id;
  }
  return null;
}

// A city's name for its own clock: "Halifax time", "Berlin time".
export const timeLabel = (city) => `${city.name} time`;
