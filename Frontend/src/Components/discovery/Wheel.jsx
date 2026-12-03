import { CATEGORY_COLORS } from '../../utils/categories';

const R = 180;
const C = 200;

function slicePath(i, n) {
  const a0 = ((i / n) * 2 * Math.PI) - Math.PI / 2;
  const a1 = (((i + 1) / n) * 2 * Math.PI) - Math.PI / 2;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p0 = [C + R * Math.cos(a0), C + R * Math.sin(a0)];
  const p1 = [C + R * Math.cos(a1), C + R * Math.sin(a1)];
  return `M${C},${C} L${p0[0].toFixed(2)},${p0[1].toFixed(2)} A${R},${R} 0 ${large} 1 ${p1[0].toFixed(2)},${p1[1].toFixed(2)} Z`;
}

const short = (s, n = 17) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The spinning wheel: one slice per candidate place, coloured by category.
 * Purely visual — the result is announced in text next to it — so the SVG
 * is hidden from screen readers.
 */
export default function Wheel({ slices, rotation, spinning }) {
  const n = Math.max(slices.length, 1);
  const seg = 360 / n;
  return (
    <div className={`wheel${spinning ? ' wheel-spinning' : ''}`} aria-hidden="true">
      <div className="wheel-pointer" />
      <svg viewBox="0 0 400 400" className="wheel-svg">
        <circle cx={C} cy={C} r={R + 12} className="wheel-rim" />
        <g className="wheel-disc" style={{ transform: `rotate(${rotation}deg)` }}>
          {slices.length === 0 ? (
            <circle cx={C} cy={C} r={R} className="wheel-empty" />
          ) : (
            slices.map((s, i) => {
              const color = CATEGORY_COLORS[s.place.category] ?? '#ffb302';
              const mid = (i + 0.5) * seg;
              return (
                <g key={s.place.name}>
                  <path d={slicePath(i, n)} fill={color} fillOpacity={i % 2 ? 0.78 : 0.92} stroke="#08090b" strokeWidth="2" />
                  <text
                    x={C}
                    y={C}
                    transform={`rotate(${mid - 90} ${C} ${C}) translate(${R - 14} 0)`}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className="wheel-label"
                  >
                    {short(s.place.name, n > 6 ? 16 : 20)}
                  </text>
                </g>
              );
            })
          )}
          {[...Array(24)].map((_, i) => (
            <circle key={i} cx={C + (R + 6) * Math.cos((i / 24) * 2 * Math.PI)} cy={C + (R + 6) * Math.sin((i / 24) * 2 * Math.PI)} r="2.6" className="wheel-bulb" />
          ))}
        </g>
        <circle cx={C} cy={C} r="30" className="wheel-hub" />
        <text x={C} y={C + 1} textAnchor="middle" dominantBaseline="middle" className="wheel-hub-text">SPIN</text>
      </svg>
    </div>
  );
}
