import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import TransNavbar from './Components/TransNavbar';
import Footer from './Components/Footer';
import ErrorBoundary from './Components/ErrorBoundary';
import Home from './Pages/Home';
import PlanJourney from './Pages/PlanJourney';
import Commutes from './Pages/Commutes';
import Departures from './Pages/Departures';
import About from './Pages/About';
import NotFound from './Pages/NotFound';
import { useServerWake } from './hooks/useServerWake';
import { useRegion } from './context/useRegion';
import './App.css';

// Leaflet is large and has no business in the main bundle — split it into
// its own chunk, only fetched when someone actually navigates to a trip.
const TripDetail = lazy(() => import('./Pages/TripDetail'));
const StationDisplay = lazy(() => import('./Pages/StationDisplay'));
const Explore = lazy(() => import('./Pages/Explore'));
const TravelTime = lazy(() => import('./Pages/TravelTime'));
const SpinTrip = lazy(() => import('./Pages/SpinTrip'));
const MeetMiddle = lazy(() => import('./Pages/MeetMiddle'));
const WhereToLive = lazy(() => import('./Pages/WhereToLive'));

// Pages laid out edge to edge under the navbar, map-first.
const FULL_BLEED_PREFIXES = ['/plan', '/explore', '/reach'];

export default function App() {
  const location = useLocation();
  const waking = useServerWake();
  const { city } = useRegion();
  const fullBleed = FULL_BLEED_PREFIXES.some((p) => location.pathname.startsWith(p));

  // The station display is a screen of its own: no navbar, no footer.
  if (/^\/departures\/[^/]+\/display\/?$/.test(location.pathname)) {
    return (
      <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<div className="page-loading-fallback">Loading…</div>}>
          <Routes location={location}>
            <Route path="/departures/:stopId/display" element={<StationDisplay />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <div className={`app-wrapper d-flex flex-column min-vh-100${fullBleed ? ' app-fullbleed' : ''}`}>
      <TransNavbar/>
      {/* Plain for now — a later stage restyles this. */}
      {waking && (
        <div className="text-center bg-warning text-dark py-2">
          Waking the server up — this can take about a minute…
        </div>
      )}
      {/* Keyed by pathname so a route that previously errored recovers on navigation. */}
      <ErrorBoundary key={location.pathname}>
        <AnimatePresence mode="wait">
          {/* Also keyed by city: switching country or city remounts the page,
              so every map, search and clock starts over in the new place. */}
          <Routes location={location} key={`${location.pathname}|${city.id}`}>
            <Route path="/"           element={<Home />} />
            {/* Keyed by location.search so navigating to /plan with new params
                while already on /plan remounts the page — see PlanJourney.jsx. */}
            <Route path="/plan"       element={<PlanJourney key={location.search} />} />
            <Route path="/commutes"   element={<Commutes />} />
            <Route path="/departures/:stopId" element={<Departures />} />
            <Route
              path="/trip/:tripId"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading…</div>}>
                  <TripDetail />
                </Suspense>
              }
            />
            <Route
              path="/explore"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading map…</div>}>
                  <Explore />
                </Suspense>
              }
            />
            <Route
              path="/reach"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading map…</div>}>
                  <TravelTime />
                </Suspense>
              }
            />
            <Route
              path="/spin"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading…</div>}>
                  <SpinTrip />
                </Suspense>
              }
            />
            <Route
              path="/meet"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading map…</div>}>
                  <MeetMiddle />
                </Suspense>
              }
            />
            <Route
              path="/live"
              element={
                <Suspense fallback={<div className="page-loading-fallback">Loading map…</div>}>
                  <WhereToLive />
                </Suspense>
              }
            />
            <Route path="/about"      element={<About />} />
            <Route path="*"           element={<NotFound />} />
          </Routes>
        </AnimatePresence>
      </ErrorBoundary>

      <Footer />
    </div>
  );
}