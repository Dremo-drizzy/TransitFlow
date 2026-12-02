# TransitFlow — Phase 3: UI upgrade plan

**Goal:** turn TransitFlow from a set of good screens into a map-first, rider-facing transit product. The focus is UI design and what a user can see and do. It is deliberately not a data or infrastructure project: that work, and live Halifax vehicle tracking, is covered by bus-truth.

**Scope agreed on 2026-12-02:**
1. Map-first journey planner
2. Departure board redesign with a full-screen Station Display mode
3. Travel-time (isochrone) map
4. Explore map with real nearby stops

**Out of scope for this phase:** Canada regions, a home dashboard, themes and PWA, a live vehicle map, data pipelines and ML. The app stays Germany-only.

**How it is built:** one branch (`phase-3-ui`), one commit per stage, with no co-author lines. It ends in a single pull request. Nothing is merged or deployed until review.

---

## Stage 0 — Shared map and design foundation
- Extract a reusable `BaseMap` component from `TripMap`. It holds the dark keyless tiles, OSM attribution, a fit-bounds helper and the zoom controls. It is lazy-loaded so Leaflet stays out of the home-page bundle.
- Add one mode-colour token set used everywhere. ICE/IC, regional, S-Bahn, U-Bahn, tram, bus, ferry and walk each get a colour, so lines, pills and map strokes match.
- Add shared UI pieces: `LinePill`, `ModeFilterChips`, `SegmentedToggle` and `Countdown`.

## Stage 1 — Backend: three capabilities the new UI needs
- **Journeys with geometry and paging.** Request leg polylines, downsampled with the existing Ramer–Douglas–Peucker code so they stay small. Expose `earlierRef`/`laterRef` for Earlier/Later, and add product filters for the mode chips.
- **`GET /api/stops/nearby?bbox=`** uses MOTIS `map/stops`. The bounding box is size-limited so it can't be used to dump a whole country, results are cached for an hour, and stops are normalised to `{id, name, lat, lon, products}`. This replaces the hard-coded list of 50 stations.
- **`GET /api/reachable?from=&maxDuration=&when=`** uses the client's `reachableFrom` (MOTIS `one-to-all`). `maxDuration` is capped at 60 min, responses are cached for 10 min, and the endpoint has its own stricter rate limit, because Transitous names one-to-all as a heavy endpoint. The frontend only calls it on an explicit button press.
- Every route is added to the allowlist in `routes.js` with validation. Each adapter gets unit tests against fixtures.

## Stage 2 — Map-first journey planner (`/plan`)
- **Desktop:** a split layout, with the search form and results on the left and a map on the right.
- **Results** each show departure → arrival, duration, number of changes, and a proportional timeline bar. The bar has one segment per leg, sized by its duration and coloured by mode, with walking shown as dotted.
- **Map:** the selected journey is drawn leg by leg in mode colours, with markers at transfers. Hovering a result previews its route.
- **Controls:** Earlier/Later buttons, mode filter chips, a wheelchair-accessible toggle, and a live "leaves in 6 min" countdown on each result.
- Expanding a result shows the leg-by-leg detail: platforms, delays, and a link to the live trip page.
- **Mobile:** the map fills the screen and the results sit in a draggable bottom sheet.

## Stage 3 — Departure board redesign (`/departures/:stopId`)
- **"By line" view (new default):** one card per line and direction. Each card has a line pill, a direction, the next three times, and a live or scheduled status for each time.
- **"Board" view:** the existing split-flap list, now paginated (30 rows, then "Show more") instead of ~200 rows on one page.
- A segmented toggle switches between the two views. Mode filter chips use the new tokens.
- **Station Display mode** (`/departures/:stopId/display`): a full-screen split-flap board styled like a TV in a station. It has a large clock, large rows, refreshes itself, uses the browser Fullscreen API, and hides the app's navigation and footer.

## Stage 4 — Explore map (`/explore`)
- A full-page map. Stops for the visible area load as you pan, with a debounce, and only from street-level zoom up.
- Stop markers are coloured by their main mode. A cluster badge appears when there are too many stops to show.
- Clicking a stop opens a popup with the name, its modes, and links to Departures, Plan from here, Plan to here and Travel time from here.
- Includes a "Locate me" button and a station search that jumps the map to the result.

## Stage 5 — Travel-time map (`/reach`)
- Pick an origin by station search, a map click, or arriving from Explore. Set the departure time and a maximum of 30, 45 or 60 minutes.
- Bands at 15, 30, 45 and 60 minutes are drawn by merging walking-radius circles around every reachable stop: each circle's radius is the time left over, multiplied by walking speed. The bands run from warm to cool colours.
- Includes a legend, hover tooltips ("Frankfurt Süd · 23 min") and a side list of the furthest places you can reach.

## Stage 6 — Integration and polish
- Navbar entries for Explore and Travel time, plus feature tiles on Home linking to them.
- **Trip page:** the map becomes sticky beside the timeline and stacks properly on mobile (fixes the very long, mismatched layout).
- Consistent loading, empty, error and rate-limited states on every new view.
- Accessibility: keyboard access for every control, and ARIA labels. Each map gets a text equivalent: a results list, a stop list or a band list.
- A responsive pass at 390px and 1400px.

## Stage 7 — Verify and hand over
- Lint, unit tests and the production build pass. Screenshots of every page at desktop and mobile size are checked.
- **README:** a new Phase 3 feature section, updated screenshots and the roadmap.
- A pull request describing each stage, ready for review.

---

## Risks and how they're handled
- **The live API can't be reached from the build environment.** The new endpoints are built against fixtures. Fixtures for `map/stops` and `one-to-all` are written from the MOTIS OpenAPI schema and labelled as synthetic. They must be checked against the live API locally during review: run `npm start` in `Backend/` and `npm run dev` in `Frontend/`.
- **Transitous usage policy.** one-to-all and routing are heavy endpoints. Mitigations: explicit button presses only, caching, a capped duration, and a separate rate limit.
- **Map tiles** are a third-party keyless provider, as today, and are unchanged.
