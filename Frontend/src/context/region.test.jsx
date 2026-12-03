import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RegionProvider } from './region';
import { useRegion } from './useRegion';
import RegionSwitcher from '../Components/RegionSwitcher';
import { getDisplayTimezone, setDisplayTimezone, GERMAN_TIMEZONE } from '../utils/transportUtils';

function Probe() {
  const { region, city } = useRegion();
  return <p data-testid="probe">{region.id}/{city.id}</p>;
}

const renderSwitcher = () =>
  render(
    <RegionProvider>
      <RegionSwitcher />
      <Probe />
    </RegionProvider>
  );

describe('RegionProvider + RegionSwitcher', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => setDisplayTimezone(GERMAN_TIMEZONE));

  it('starts in Halifax, on Halifax time', () => {
    renderSwitcher();
    expect(screen.getByTestId('probe')).toHaveTextContent('ca/halifax');
    expect(getDisplayTimezone()).toBe('America/Halifax');
    expect(screen.getByRole('radio', { name: 'CA' })).toHaveAttribute('aria-checked', 'true');
  });

  it('switches country and city, and remembers the choice', () => {
    const { unmount } = renderSwitcher();
    fireEvent.click(screen.getByRole('radio', { name: 'DE' }));
    expect(screen.getByTestId('probe')).toHaveTextContent('de/berlin');
    expect(getDisplayTimezone()).toBe('Europe/Berlin');
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'hamburg' } });
    expect(screen.getByTestId('probe')).toHaveTextContent('de/hamburg');
    unmount();
    renderSwitcher();
    expect(screen.getByTestId('probe')).toHaveTextContent('de/hamburg');
  });

  it('ignores a corrupt saved choice', () => {
    localStorage.setItem('tf.region.v1', '{not json');
    renderSwitcher();
    expect(screen.getByTestId('probe')).toHaveTextContent('ca/halifax');
  });
});
