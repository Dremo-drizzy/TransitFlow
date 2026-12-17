import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useState } from 'react';
import StationAutocomplete from './StationAutocomplete';
import { useLocations } from '../hooks/useLocation';

vi.mock('../hooks/useLocation', () => ({ useLocations: vi.fn() }));

const RESULTS = [
  { type: 'station', id: 'ca-1', name: 'Mumford Terminal', area: 'West End, Halifax' },
  { type: 'location', kind: 'place', id: '44.64866,-63.62055', name: 'Halifax Shopping Centre', area: 'West End, Halifax' },
  { type: 'location', kind: 'address', id: '44.64092,-63.57850', name: '1333 South Park Street' },
];

function Harness({ onSelect, ...props }) {
  const [value, setValue] = useState('');
  const [selected, setSelected] = useState(null);
  return (
    <StationAutocomplete
      label="From"
      value={value}
      onChange={setValue}
      selected={selected}
      onSelect={(loc) => {
        setSelected(loc);
        onSelect(loc);
      }}
      {...props}
    />
  );
}

describe('StationAutocomplete', () => {
  beforeEach(() => {
    vi.mocked(useLocations).mockReset();
    vi.mocked(useLocations).mockReturnValue({ data: RESULTS, isLoading: false });
  });

  it('labels each result as a stop, place or address, with its area', () => {
    render(<Harness onSelect={() => {}} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hal' } });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveTextContent('Mumford TerminalStop · West End, Halifax');
    expect(options[1]).toHaveTextContent('Place · West End, Halifax');
    expect(options[2]).toHaveTextContent('Address');
  });

  it('selects a place like a stop', () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hal' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: /Halifax Shopping Centre/ }));
    expect(onSelect).toHaveBeenLastCalledWith(RESULTS[1]);
    expect(screen.getByRole('combobox')).toHaveValue('Halifax Shopping Centre');
  });

  it('passes stopsOnly to the search', () => {
    render(<Harness onSelect={() => {}} stopsOnly />);
    expect(vi.mocked(useLocations).mock.calls.at(-1)[1]).toEqual({ stopsOnly: true });
  });

  describe('Use my location', () => {
    it('is the first option, and selects the person\'s position', async () => {
      navigator.geolocation = {
        getCurrentPosition: (ok) => ok({ coords: { latitude: 44.6489, longitude: -63.6188 } }),
      };
      const onSelect = vi.fn();
      render(<Harness onSelect={onSelect} myLocation />);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ha' } });
      const [first] = screen.getAllByRole('option');
      expect(first).toHaveTextContent('Use my location');
      fireEvent.mouseDown(first);
      await waitFor(() => expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'here', id: '44.64890,-63.61880' })));
      expect(screen.getByRole('combobox')).toHaveValue('My location');
    });

    it('says so when the position can\'t be had', async () => {
      navigator.geolocation = { getCurrentPosition: (_ok, fail) => fail(new Error('denied')) };
      render(<Harness onSelect={() => {}} myLocation />);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ha' } });
      fireEvent.mouseDown(screen.getAllByRole('option')[0]);
      expect(await screen.findByRole('alert')).toHaveTextContent(/could not get your location/i);
    });

    it('is left out unless asked for', () => {
      render(<Harness onSelect={() => {}} />);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ha' } });
      expect(screen.queryByText('Use my location')).toBeNull();
    });
  });
});
