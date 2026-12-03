# TransitFlow — Phase 4: Canada + three discovery features

**Status: built 2026-12-03 on branch `phase-4-canada-discovery`. Every stage was tested live on the owner's laptop. See the README's Phase 4 section.**

**Goal:** make TransitFlow useful where you live now, and give people a fun, easy-to-explain reason to open it. That means a Canada/Germany switch (Canada first) and three features that work in both countries:

1. **Spin a Trip:** for people who want a break or some fun. Spin a wheel and get sent to a fun place in your city that you can reach by transit, with the exact route.
2. **Meet in the Middle:** two people, two starting points, one fair place to meet, with each person's route.
3. **Where Should I Live?:** pick your school or work and see which neighbourhoods give you an easy commute.

**How it's built:**
- A new branch, `phase-4-canada-discovery`, branched from `phase-3-ui` (PR #7). It goes to review as its own pull request once #7 is merged.
- One commit per stage, authored as you, with no co-author lines. Nothing reaches `main` or deployment without your review.

---

## Stage 1: the Canada/Germany switch

**Frontend**
- A `RegionContext` that knows the active country (Canada or Germany) and its current city. It's remembered in the browser, and Canada is the default.
- A **CA | DE** toggle in the navbar, plus a city picker. Switching moves every map and every search to that country.
- A region config file (`utils/regions.js`) holding each country's cities, map starting views and featured stations:
  - **Canada:** Halifax (the default), Toronto, Montréal, Vancouver.
  - **Germany:** Berlin, Munich, Hamburg, Cologne.
- Every page reads the region:
  - home page quick search and "nearest station";
  - planner, Explore and travel-time map starting views;
  - featured station boards;
  - the Station Display date.

**Backend**
- Station search gets a `region` (and city) parameter that biases results toward that country. The underlying search engine accepts a location to rank results around.
- Germany keeps working exactly as before.

**Tests:** region config, the toggle remembering your choice, and search biasing.

## Stage 2: local time everywhere

- Today every time is forced to German time (`Europe/Berlin` in three places).
- Times will show in **the station's own local time** instead: Halifax is Atlantic time, Toronto Eastern, Vancouver Pacific, and Germany Central European.
- Each city has its own timezone, and stops are matched to the nearest supported city.
- Labels change from "German time" to "Halifax time" (and so on).
- The date pickers convert using the right timezone, including across daylight-saving changes.
- **Tests:** formatting in each timezone, and daylight-saving edge cases in both countries.

## Stage 3: city content

- A small, hand-picked data file per city:
  - **Fun places** (about 15 per city), each with a name, category (nature, views, food & markets, culture, history, nightlife, quirky), a one-line "why go", and coordinates. For example, Halifax: Point Pleasant Park, the Halifax Seaport Farmers' Market, the Citadel, the Public Gardens, McNabs Island ferry, and so on.
  - **Neighbourhoods** (about 10–14 per city), each with a name, a centre point, and a short description ("student area", "quiet, family", "lively, downtown").
- The coordinates come from my own knowledge, so they're approximate. You should spot-check a few cities on a map during review.
- No rent prices. There's no reliable free source, and made-up numbers would hurt the project.
- **Tests:** every entry has valid coordinates inside its city, a known category and no duplicates.

## Stage 4: Spin a Trip (`/spin`)

1. **Set up:**
   - Choose where you are: a station search or "Use my location".
   - Choose how much time you have: 20, 30, 45 or 60 minutes.
   - Optionally pick a vibe: nature, food, culture, views, nightlife, quirky.
2. **Spin:** one travel-time request finds every place reachable in your time. Only fun places you can actually get to make it onto the wheel.
3. **The wheel:** an animated spinning wheel of those places. It lands on one.
4. **Result card:** the place name, its category, why it's fun, travel time, how many transfers, and the next departure ("Leave in 6 min on Route 1").
   - **Take me there** opens the planner with the journey to the nearest stop, plus the walk.
   - **Spin again** excludes places you've already landed on.
5. **Empty state:** "Nothing fun within 20 min — try 45?"

**Tests:** filtering by reachability and vibe, no repeats, and the empty state.

## Stage 5: Meet in the Middle (`/meet`)

1. **Two starting points:** "You" and "Your friend", each a station search or a point on the map.
2. **Two travel-time requests**, one from each person, are combined. For every place both of you can reach, it scores:
   - **fairness**: how evenly the travel time is split;
   - **total time**: lower is better.
3. **Suggestions:** the top 5 meeting spots. Fun places and major stations rank higher, because you want somewhere to actually go.
   - Each spot shows "You 18 min · Friend 21 min", a fairness badge, and both routes.
4. **Map:** both people's travel-time areas overlaid in two colours, with the suggested spots pinned where they overlap.
5. **Plan buttons:** "Plan for me" and "Plan for my friend" open the planner for each person.

**Tests:** the fairness scoring, ties, no overlap ("you're too far apart; try 60 min"), and the same start for both people.

## Stage 6: Where Should I Live? (`/live`)

1. **Your destination:** pick your school or work (e.g. Dalhousie, StFX, U of T, TU Berlin), set "arrive by 9:00 on a weekday", and optionally a maximum commute and maximum transfers.
2. **One "arrive-by" travel-time request** gives how long it takes to reach your destination from everywhere around it. It calls the routing engine's arrive-by mode directly, because the current client only supports leaving-at.
3. **Map:** neighbourhoods coloured by commute time, from green to red.
4. **Ranked list** of neighbourhoods: commute time, transfers, the description, and a "See the route" link to the planner.
5. **Filters:** "under 30 min", "no transfers", sort by commute.

**Tests:** neighbourhood scoring from nearby reached stops, filters, and neighbourhoods with no reachable stop.

## Stage 7: integration and hand-over

- Navbar entries and home-page feature tiles for Spin, Meet and Live. They follow the selected country.
- Consistent loading, empty, error and rate-limit states on every new page.
- Accessibility: keyboard use for the wheel, and text lists alongside every map.
- **Backend load:** each feature makes at most 1–2 travel-time requests per press, all cached. The per-person limit rises from 6 to 10 requests per minute so Meet in the Middle has room.
- **Checks:**
  - all tests pass;
  - every page in Canada and Germany at phone and desktop sizes;
  - no console errors;
  - no sideways scrolling.
- README update, then a pull request with a "what to test on your laptop" checklist.

---

## Risks

- **Live data:** my workspace can't reach Transitous, so Canadian results and the arrive-by request are built from the API documentation and tested on sample data. Run it on your laptop before Friday. Halifax, Toronto, Montréal and Vancouver are the safest cities to demo.
- **Smaller towns:** around Antigonish, coverage may be thin. The demo cities are the four big ones plus the four German ones.
- **Curated coordinates** are approximate and need a quick check.
- **Time:** about a day of building. If it runs late, the order above is the priority order: the switch, then Spin, then Meet, then Live.

---

## Research results: tested live on the laptop (2026-12-03, ~4 am Halifax)

These checks ran on the owner's laptop, which can reach Transitous and the OpenStreetMap tile server.

**Phase 3, on live data: all working.**
- Halifax journeys come back with real leg shapes, and Earlier/Later paging works.
- Explore found 90 stops in downtown Halifax.
- The travel-time map found 228 stops within 30 minutes of downtown Halifax, and 2,252 from Berlin Hbf.
- Screenshot taken: the planner from Water St Terminal to Halifax VIA, on real map tiles.

**Coverage.** Stops reachable within 30 minutes, from each city's centre (one-to-all at 30 min):

| City | Stops |
|---|---|
| Toronto | 1,198 |
| Montréal | 1,613 |
| Vancouver | 888 |
| Munich | 3,015 |
| Hamburg | 1,199 |
| Cologne | 887 |

**Arrive-by.** `one-to-all` with `arriveBy=true` works. It found 574 stops within 45 minutes of Dalhousie when arriving by 9:00, and each answer includes a `departure` time and the number of transfers (`k`).

**Place search.** Geocoding returns named places with categories, so curated fun places can be checked against it (Point Pleasant Park, Citadel `castle`). Name matching is needed: "Public Gardens" matched a dentist.

**Things Phase 4 must handle:**
1. Station search is worldwide (it returned a US stop for "Water St Terminal"), so results need filtering by country.
2. Times come back with a +01:00 offset (the client's German profile). The instant is correct; it must be displayed in the station's own timezone. Places from MOTIS carry `tz` (for example, `America/Halifax`).
3. Halifax stop names carry stop codes, such as "(6102)". Strip them for display.
4. At 4 am Halifax has very few departures. Demos should use daytime times.
