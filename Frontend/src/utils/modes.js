// One colour per transport mode, used everywhere a mode is shown — line
// pills, filter chips, timeline bars, map strokes and stop markers — so a
// green S-Bahn in a journey result is the same green on the map beside it.
//
// Hex values, not CSS custom properties: Leaflet sets stroke colours as SVG
// attributes, where var(--…) never resolves (see TripMap). The same values
// are mirrored as --mode-* in css/theme.css for stylesheets.
export const MODES = {
  nationalExpress: { label: 'ICE', name: 'High-speed', color: '#f1f5f9' },
  national: { label: 'IC/EC', name: 'Long-distance', color: '#fb923c' },
  regionalExpress: { label: 'RE', name: 'Regional express', color: '#a78bfa' },
  regional: { label: 'RE/RB', name: 'Regional', color: '#a78bfa' },
  suburban: { label: 'S', name: 'S-Bahn', color: '#34d399' },
  subway: { label: 'U', name: 'U-Bahn', color: '#60a5fa' },
  tram: { label: 'Tram', name: 'Tram', color: '#f87171' },
  bus: { label: 'Bus', name: 'Bus', color: '#e879f9' },
  ferry: { label: 'Ferry', name: 'Ferry', color: '#22d3ee' },
  taxi: { label: 'Taxi', name: 'On-demand', color: '#facc15' },
  walk: { label: 'Walk', name: 'Walk', color: '#7e8794' },
};

const FALLBACK = { label: '', name: 'Transit', color: '#ffb302' };

// What riders in Canada call the same modes: nobody in Toronto rides a
// "U-Bahn". Germany keeps the names above.
const CANADIAN_NAMES = {
  nationalExpress: 'High-speed rail',
  national: 'Intercity rail',
  regionalExpress: 'Regional rail',
  regional: 'Regional rail',
  suburban: 'Commuter rail',
  subway: 'Metro',
  tram: 'LRT / streetcar',
};

/** A mode's name as riders in that country say it. */
export const modeName = (product, region) =>
  (region === 'ca' && CANADIAN_NAMES[product]) || modeOf(product).name;

// Biggest mode first: a stop that serves ICE and buses is drawn as an ICE stop.
export const PRODUCT_RANK = [
  'nationalExpress', 'national', 'regionalExpress', 'regional',
  'suburban', 'subway', 'tram', 'bus', 'ferry', 'taxi',
];

export const modeOf = (product) => MODES[product] ?? FALLBACK;
export const modeColor = (product) => modeOf(product).color;

// A journey leg's mode: walking legs have no line.
export const legProduct = (leg) => (leg?.walking ? 'walk' : leg?.line?.product);

export const mainProduct = (products = []) =>
  [...products].sort((a, b) => PRODUCT_RANK.indexOf(a) - PRODUCT_RANK.indexOf(b))[0];

// `#rrggbb` + alpha -> rgba(), for tinted pill backgrounds and glows.
export function withAlpha(hex, alpha) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex ?? '');
  if (!m) return hex;
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
