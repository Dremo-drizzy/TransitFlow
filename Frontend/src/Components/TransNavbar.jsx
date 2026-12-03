import React from 'react';
import { Navbar, Nav, Container, NavDropdown } from 'react-bootstrap';
import { Link, NavLink, useLocation } from 'react-router-dom';
import RegionSwitcher from './RegionSwitcher';
import '../css/TransNavbar.css';

const DISCOVER = [
  { to: '/spin', label: 'Spin a Trip', hint: 'Somewhere fun, picked for you' },
  { to: '/meet', label: 'Meet in the Middle', hint: 'A fair spot for two' },
  { to: '/live', label: 'Where should I live?', hint: 'Neighbourhoods by commute' },
  { to: '/reach', label: 'Travel-time map', hint: 'How far you get in an hour' },
];

export default function TransNavbar() {
  const { pathname } = useLocation();
  const inDiscover = DISCOVER.some((d) => pathname.startsWith(d.to));
  return (
    <Navbar expand="lg" className="navbar-custom bg-black px-3 fixed-top">
      <Container fluid>
        <Navbar.Brand as={Link} to="/" className="brand-logo">
          <svg
            className="brand-icon"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            aria-hidden="true"
          >
            <rect x="4" y="3" width="16" height="13" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <line x1="4" y1="9" x2="20" y2="9" stroke="currentColor" strokeWidth="1.6" />
            <line x1="12" y1="3" x2="12" y2="9" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="8" cy="19" r="1.6" fill="currentColor" />
            <circle cx="16" cy="19" r="1.6" fill="currentColor" />
            <line x1="6" y1="16" x2="4" y2="19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="18" y1="16" x2="20" y2="19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span className="brand-text">TransitFlow</span>
        </Navbar.Brand>

        <Navbar.Toggle aria-controls="main-nav" />

        <Navbar.Collapse id="main-nav">
          <Nav className="main-nav ms-auto gap-3 align-items-lg-center">
            <Nav.Link as={NavLink} to="/">Home</Nav.Link>
            <Nav.Link as={NavLink} to="/plan">Plan</Nav.Link>
            <Nav.Link as={NavLink} to="/explore">Explore</Nav.Link>
            <NavDropdown
              title="Discover"
              id="discover-menu"
              className={`discover-dropdown${inDiscover ? ' active' : ''}`}
              menuVariant="dark"
            >
              {DISCOVER.map((d) => (
                <NavDropdown.Item key={d.to} as={NavLink} to={d.to} className="discover-item">
                  <span className="discover-item-label">{d.label}</span>
                  <span className="discover-item-hint">{d.hint}</span>
                </NavDropdown.Item>
              ))}
            </NavDropdown>
            <Nav.Link as={NavLink} to="/commutes">Commutes</Nav.Link>
          </Nav>
          <div className="ms-lg-4 my-2 my-lg-0">
            <RegionSwitcher />
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
