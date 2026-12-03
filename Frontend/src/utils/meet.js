import { haversine } from './geo';
import { timeToPlace } from './discovery';

// Where people actually want to meet: a fun place beats a neighbourhood's
// main street, which beats a bare bus stop — by this many minutes of
// travel. A stop is still suggested when nothing nicer is fair.
const BONUS_MIN = { place: 8, area: 5, stop: 0 };
// Two suggestions closer than this are the same meeting point.
const SAME_SPOT_M = 600;

export function fairness(a, b) {
  const gap = Math.abs(a - b);
  if (gap <= 5) return { label: 'Very fair', tone: 'green', gap };
  if (gap <= 12) return { label: 'Fair', tone: 'amber', gap };
  return { label: 'Uneven', tone: 'red', gap };
}

// Lower is better: the longer of the two trips, plus a penalty for making
// one person travel much longer than the other.
const score = (c) => Math.max(c.a.minutes, c.b.minutes) + 0.35 * Math.abs(c.a.minutes - c.b.minutes) - BONUS_MIN[c.kind];

/**
 * Where two people should meet. Candidates are the city's fun places and
 * neighbourhoods (each person's time = their best ride + walk to it) and
 * every stop both of them can reach directly. Ranked by `score`, with
 * near-duplicates dropped, the best `limit` returned. Pure.
 */
export function meetingSpots(stopsA, stopsB, places, { limit = 5, areas = [] } = {}) {
  const candidates = [];

  const add = (kind, item, about) => {
    const a = timeToPlace(item, stopsA);
    const b = timeToPlace(item, stopsB);
    if (!a || !b) return;
    candidates.push({
      kind,
      name: item.name,
      about,
      category: item.category,
      lat: item.lat,
      lon: item.lon,
      a: { minutes: a.total, stop: a.stop, transfers: a.transfers },
      b: { minutes: b.total, stop: b.stop, transfers: b.transfers },
    });
  };
  for (const place of places ?? []) add('place', place, place.why);
  for (const area of areas ?? []) add('area', area, area.about);

  const byId = new Map((stopsB ?? []).filter((s) => s.id).map((s) => [s.id, s]));
  for (const sa of stopsA ?? []) {
    const sb = sa.id && byId.get(sa.id);
    if (!sb) continue;
    candidates.push({
      kind: 'stop',
      name: sa.name,
      about: 'A stop you can both get to directly.',
      lat: sa.latitude,
      lon: sa.longitude,
      a: { minutes: sa.duration, stop: sa, transfers: sa.transfers },
      b: { minutes: sb.duration, stop: sb, transfers: sb.transfers },
    });
  }

  candidates.sort((x, y) => score(x) - score(y));

  const picked = [];
  for (const c of candidates) {
    if (picked.some((p) => haversine({ lat: p.lat, lon: p.lon }, { lat: c.lat, lon: c.lon }) < SAME_SPOT_M)) continue;
    picked.push({ ...c, fairness: fairness(c.a.minutes, c.b.minutes) });
    if (picked.length === limit) break;
  }
  return picked;
}
