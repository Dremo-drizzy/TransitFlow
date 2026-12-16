// "in 6 min", "now", "left 3 min ago" — how far away a departure is, for the
// countdowns on journey results and line cards. Pure, so the components that
// show it can be driven by one shared ticking clock.
export function countdownParts(target, now = new Date()) {
  const t = target instanceof Date ? target.getTime() : Date.parse(target);
  if (Number.isNaN(t)) return null;
  const mins = Math.round((t - now.getTime()) / 60_000);
  if (mins < 0) return { mins, text: `left ${-mins} min ago`, tone: 'past' };
  if (mins === 0) return { mins, text: 'now', tone: 'now' };
  if (mins < 60) return { mins, text: `in ${mins} min`, tone: mins <= 5 ? 'soon' : 'later' };
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { mins, text: m ? `in ${h} h ${m} min` : `in ${h} h`, tone: 'later' };
}

// The compact form for dense rows ("6'" style boards use): "now", "6", "1h".
export function shortCountdown(target, now = new Date()) {
  const parts = countdownParts(target, now);
  if (!parts) return '';
  if (parts.mins <= 0) return 'now';
  if (parts.mins < 60) return `${parts.mins} min`;
  return `${Math.floor(parts.mins / 60)} h`;
}
