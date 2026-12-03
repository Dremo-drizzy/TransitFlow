import { displayTime, sortByShownTime } from './transportUtils';
import { PRODUCT_RANK, modeName } from './modes';

const shownMs = (dep) => Date.parse(displayTime(dep.plannedWhen, dep.when, dep.cancelled).time);

// "M41" < "M45" < "M100", not "M100" < "M41".
const natural = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

/**
 * A station board regrouped the way riders look for their bus: one entry per
 * line and direction, with that line's next departures. Groups are ordered
 * by mode (rail before road) and then by line name, so the layout stays put
 * between refreshes instead of reshuffling every 30 seconds by whichever
 * line happens to leave next. Pure.
 */
export function groupByLine(departures, { perLine = 3 } = {}) {
  const groups = new Map();
  for (const dep of sortByShownTime(departures)) {
    const name = dep.line?.name ?? dep.line?.fahrtNr ?? '?';
    const direction = (dep.direction ?? '').trim();
    const key = `${name}|${direction.toLowerCase()}`;
    if (!groups.has(key)) {
      groups.set(key, { key, name, direction, product: dep.line?.product, departures: [] });
    }
    const g = groups.get(key);
    if (g.departures.length < perLine) g.departures.push(dep);
  }
  return [...groups.values()].sort((a, b) => {
    const ra = rank(a.product);
    const rb = rank(b.product);
    return ra - rb || natural.compare(a.name, b.name) || a.direction.localeCompare(b.direction);
  });
}

const rank = (product) => {
  const i = PRODUCT_RANK.indexOf(product);
  return i === -1 ? PRODUCT_RANK.length : i;
};

/** Line groups gathered under one heading per mode ("S-Bahn", "Bus"). */
export function sectionsByMode(groups, region) {
  const sections = [];
  for (const g of groups) {
    // RE and RB share one heading, as they share one filter chip.
    const product = g.product === 'regionalExpress' ? 'regional' : g.product;
    let section = sections[sections.length - 1];
    if (!section || section.product !== product) {
      section = { product, title: modeName(product, region), groups: [] };
      sections.push(section);
    }
    section.groups.push(g);
  }
  return sections;
}

// The next departure a group shows first; used by the board's "next" sort.
export const nextDepartureMs = (group) => shownMs(group.departures[0]);
