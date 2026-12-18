import { useState, useId } from 'react';
import { Form, ListGroup, Spinner } from 'react-bootstrap';
import { useLocations } from '../hooks/useLocation';
import { getUserLocation } from '../utils/transportUtils';
import { placeAt, kindLabel, iconKind } from '../utils/places';
import '../css/StationAutocomplete.css';

const MY_LOCATION = { special: 'here', id: '__my-location__', name: 'Use my location' };

function KindIcon({ kind }) {
  if (kind === 'here') {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'stop') {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
        <rect x="5" y="3" width="14" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M5 11h14M9 17v4M15 17v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'address') {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
        <path d="M4 11 12 4l8 7v9H4v-9Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M10 20v-5h4v5" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
      <path d="M12 21s7-7.58 7-12a7 7 0 1 0-14 0c0 4.42 7 12 7 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

/**
 * The shared search box for a stop, a place or an address. Closes on
 * blur/Escape, supports arrow-key navigation with Enter to select, and
 * exposes the standard combobox/listbox/option ARIA roles.
 *
 * `myLocation` adds "Use my location" as the first option, which selects the
 * person's position as a place. `stopsOnly` limits results to stops.
 */
export default function StationAutocomplete({
  label,
  value,
  onChange,
  selected,
  onSelect,
  placeholder,
  myLocation = false,
  stopsOnly = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const id = useId();

  const { data: results, isLoading } = useLocations(value, { stopsOnly });
  const options = [...(myLocation ? [MY_LOCATION] : []), ...(results || [])];
  const showList = isOpen && options.length > 0;

  const closeList = () => {
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const locateMe = () => {
    closeList();
    setLocating(true);
    setLocError('');
    getUserLocation()
      .then((point) => {
        const here = placeAt(point, 'My location', 'here');
        onSelect(here);
        onChange(here.name);
      })
      .catch(() => setLocError('Could not get your location. Check the browser permission, or search instead.'))
      .finally(() => setLocating(false));
  };

  const commitSelection = (loc) => {
    if (loc.special === 'here') {
      locateMe();
      return;
    }
    onSelect(loc);
    onChange(loc.name);
    closeList();
  };

  const handleChange = (e) => {
    onChange(e.target.value);
    onSelect(null);
    setLocError('');
    setIsOpen(true);
    setActiveIndex(-1);
  };

  const handleFocus = () => {
    // Don't reopen the list for a value that's already a confirmed
    // selection — only when the caller has typed something new.
    if (options.length > 0 && selected?.name !== value) setIsOpen(true);
  };

  const handleKeyDown = (e) => {
    if (!showList) {
      if (e.key === 'ArrowDown' && options.length > 0) setIsOpen(true);
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % options.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
        break;
      case 'Enter':
        if (activeIndex >= 0) {
          e.preventDefault();
          commitSelection(options[activeIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeList();
        break;
      default:
        break;
    }
  };

  const handleBlur = () => {
    // A blur fires before a mousedown-triggered click on an option would —
    // give the option's onMouseDown a moment to run first.
    setTimeout(closeList, 100);
  };

  const activeOptionId = activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined;

  return (
    <div className="station-autocomplete input-wrapper">
      {label && <Form.Label htmlFor={id}>{label}</Form.Label>}
      <Form.Control
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={`${id}-listbox`}
        aria-activedescendant={activeOptionId}
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        autoComplete="off"
      />
      {(isLoading || locating) && (
        <span className="autocomplete-status" role="status">
          <Spinner size="sm" /> {locating ? 'Finding your location…' : null}
        </span>
      )}
      {locError && <p className="form-hint-error" role="alert">{locError}</p>}
      {showList && (
        <ListGroup as="ul" role="listbox" id={`${id}-listbox`} className="suggestions-list">
          {options.map((loc, i) => {
            const kind = loc.special === 'here' ? 'here' : iconKind(loc);
            const meta = loc.special === 'here' ? 'Start from where you are' : [kindLabel(loc), loc.area].filter(Boolean).join(' · ');
            return (
              <ListGroup.Item
                as="li"
                key={`${loc.id}-${i}`}
                id={`${id}-option-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                active={i === activeIndex}
                action
                className={`suggestion suggestion-${kind}`}
                // onMouseDown, not onClick — it fires before the input's blur
                // handler, so the selection commits before the list closes.
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitSelection(loc);
                }}
              >
                <span className="suggestion-icon">
                  <KindIcon kind={kind} />
                </span>
                <span className="suggestion-text">
                  <span className="suggestion-name">{loc.name}</span>
                  {meta && <span className="suggestion-meta">{meta}</span>}
                </span>
              </ListGroup.Item>
            );
          })}
        </ListGroup>
      )}
    </div>
  );
}
