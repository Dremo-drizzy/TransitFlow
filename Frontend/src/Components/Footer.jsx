import { useRegion } from '../context/useRegion';
import { timeLabel } from '../utils/regions';
import { Link } from 'react-router-dom';
import { Container } from 'react-bootstrap';
import '../css/Footer.css';

export default function Footer() {
  const { city } = useRegion();
  return (
    <footer className="footer-custom mt-auto text-center">
      <Container fluid="lg">
        <small className="d-block">All times are {timeLabel(city)} ({city.tz})</small>
        <small>
          Data:{' '}
          <a href="https://transitous.org/sources/" target="_blank" rel="noopener noreferrer">
            Transitous
          </a>
          {' · © '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap contributors
          </a>
          {' · '}
          <a href="https://github.com/Dremo-drizzy/TransitFlow" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          {' · '}
          <Link to="/about">About</Link>
        </small>
      </Container>
    </footer>
  );
}