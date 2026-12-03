import { Container } from 'react-bootstrap';

export default function About() {
  return (
    <Container fluid="lg" className="py-5">
      <h2>About TransitFlow</h2>
      <p className="text-muted">
        TransitFlow is a map-first public transit app for Canada and Germany: a journey
        planner that draws every connection on a map, live departure boards
        (with a full-screen station display mode), an Explore map of every
        stop around you, and a travel-time map of how far transit gets you
        in an hour — plus three ways to discover a city: Spin a Trip (a wheel
        of fun places you can reach right now), Meet in the Middle (a fair
        place for two people to meet) and Where Should I Live? (every
        neighbourhood ranked by commute to your campus or work). It covers
        Halifax, Toronto, Montréal and Vancouver, and Berlin, Munich, Hamburg
        and Cologne. Timetables,
        departures and routes come from{' '}
        <a href="https://transitous.org/sources/" target="_blank" rel="noopener noreferrer">
          Transitous
        </a>
        , an open public-transport data service; map data is © OpenStreetMap
        contributors. Real-time predictions aren&apos;t available from all
        operators, so many departures — buses and trams especially — show
        their scheduled time only.
      </p>
    </Container>
  );
}
