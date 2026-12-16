# TransitFlow

TransitFlow is a public transport app for Canada and Germany. You can plan a trip on a map, watch live departures at any station, follow a bus or train as it moves, and get suggestions for where to go based on how far you can actually travel in the time you have.

It works in eight cities: Halifax, Toronto, Montréal and Vancouver in Canada, and Berlin, Munich, Hamburg and Cologne in Germany. All transit data comes from [Transitous](https://transitous.org), a free, open source routing service.

**Live demo:** https://german-api-project-frontend.onrender.com

The backend runs on Render's free tier, so the first request after a quiet period can take about 20 seconds while the server wakes up.

![Where Should I Live in Halifax: neighbourhoods ranked by commute time on a map](docs/images/where-to-live-halifax.png)

## What it does

**Plan a journey.** Search between two stations and see every connection drawn on a map. Each result has a timeline bar showing how long you spend on each vehicle, walking and waiting, plus a countdown to when it leaves. You can filter by mode and ask for step-free (wheelchair accessible) routes.

**Live departures.** Every station has a live board that refreshes every 30 seconds. It shows delays, platform changes and cancellations. It also marks departures with no live data as SCHEDULED, so a bus with no tracking isn't shown as "on time". You can view the board by line, or as a full-screen split-flap station sign.

**Follow a trip.** Pick any departure to see its route on a map, with the vehicle moving along the real track and a list of its stops and delays.

**Explore.** Pan around a map of the city and the stops in view load as you go. Tap a stop to see what leaves from it next.

**Discover the city.** Three features answer everyday questions using real travel times:
- *Spin a Trip*: tell it where you are and how long you have, and it spins a wheel of places you can actually reach in that time.
- *Meet in the Middle*: enter two starting points and it suggests places that are a fair trip for both people.
- *Where Should I Live?*: pick a campus or workplace and it ranks neighbourhoods by door-to-door commute.

Switching between Canada and Germany changes everything at once: station search, maps, the names of transport modes, and the timezone every time is shown in.

## Screenshots

| Meet in the Middle (Halifax) | Spin a Trip (Berlin) |
|---|---|
| ![Meet in the Middle: two starting points and ranked meeting spots on a map](docs/images/meet-in-the-middle-halifax.png) | ![Spin a Trip: a wheel landed on the Berliner Fernsehturm, 11 minutes away](docs/images/spin-a-trip-berlin.png) |

| Station display | Departures by line |
|---|---|
| ![Full-screen split-flap station display for Berlin Hbf](docs/images/station-display.png) | ![Departures grouped into one card per line](docs/images/departures-by-line.png) |

| Live trip map | Departures board |
|---|---|
| ![The M41 bus in Berlin on a dark map with its stop timeline](docs/images/trip-map.png) | ![Departures board for Kassel-Wilhelmshöhe with delays](docs/images/departures-board.png) |

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite, React Router, TanStack Query, React Bootstrap, Leaflet |
| Backend | Node.js, Express |
| Data | Transitous (MOTIS) through `motis-fptf-client` |
| Testing | Vitest, Testing Library |
| CI and hosting | GitHub Actions, Render |

## How it works

The React app never talks to Transitous directly. Every request goes through a small Express server in `Backend/`, which does four things:

1. **Identifies the app.** Transitous asks every client to send a name, version and contact address. Browsers don't allow JavaScript to set that header, so it has to come from a server.
2. **Caches responses.** On the free tier, all visitors share one server. If five people open the same station's board, Transitous gets one request instead of five.
3. **Only allows known requests.** `Backend/routes.js` lists every route the app needs, with the parameters each one accepts. Anything else is rejected, so the server can't be used as an open proxy.
4. **Cleans up the data before caching it.** `Backend/adapters/transitous.js` reshapes Transitous responses into what the frontend expects, and fixes three problems I found by running real data through the app:
   - Departures with no live prediction looked "on time". In one Berlin sample, 128 of 204 departures would have been wrong. They now show as SCHEDULED.
   - A single long-distance trip's route was about 1 MB of map points. Simplifying the line cut it to about 66 KB (94% smaller) while staying within 30 metres of the original.
   - Trip data left out the first and last stops, so the vehicle marker started in the wrong place. The adapter adds them back.

## Run it locally

You need Node.js 20 or newer.

**Backend** (runs on port 5000):
```bash
cd Backend
npm install
npm start
```

**Frontend** (opens on http://localhost:5173):
```bash
cd Frontend
npm install
npm run dev
```

The frontend's dev server forwards `/api` requests to the backend, so nothing else needs configuring. To point it at a deployed backend, copy `Frontend/.env.example` to `Frontend/.env` and set `VITE_API_BASE_URL`.

**Tests:** run `npm test` in either folder. GitHub Actions runs linting, tests and a production build on every push and pull request.

## Deployment

Both halves are deployed on Render from the `main` branch.

- **Frontend** (static site): root directory `Frontend`, build command `npm install && npm run build`, publish directory `dist`. Set `VITE_API_BASE_URL` to the backend's `/api` URL. It also needs a rewrite rule in the Render dashboard, from `/*` to `/index.html`, so that direct links like `/plan` load instead of returning Not Found.
- **Backend** (web service): root directory `Backend`, start command `npm start`. Set `ALLOWED_ORIGINS` to the frontend's URL. The other settings are optional and listed in `Backend/.env.example`.

## Known limitations

- Most buses and trams don't publish live predictions, so they show scheduled times only.
- Times follow the selected city. A Vancouver stop viewed with Halifax selected shows Halifax time.
- The discovery features use hand-picked lists of places and neighbourhoods. Walking times are estimated from straight-line distance, not real streets.
- Late at night very little runs, so Spin a Trip and Meet in the Middle work best during the day.
- Testing covers logic and components. There are no end-to-end browser tests yet.

## Credits

Transit data from [Transitous](https://transitous.org). Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Built with Claude Code as a pair programmer.

## License

MIT. See [LICENSE](LICENSE).
