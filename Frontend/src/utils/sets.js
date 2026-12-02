// Toggle one id in a Set, immutably — the state shape the filter chips use.
export function toggleInSet(set, id) {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}
