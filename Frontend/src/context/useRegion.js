import { createContext, useContext } from 'react';
import { DEFAULT_REGION, regionById } from '../utils/regions';

export const RegionContext = createContext(null);

// Outside a provider (some unit tests) this answers the default, so every
// test doesn't need a provider of its own.
const FALLBACK = (() => {
  const region = regionById(DEFAULT_REGION);
  return { region, city: region.cities[0], setRegion: () => {}, setCity: () => {} };
})();

/** The active country and city — see RegionProvider in context/region.jsx. */
export const useRegion = () => useContext(RegionContext) ?? FALLBACK;
