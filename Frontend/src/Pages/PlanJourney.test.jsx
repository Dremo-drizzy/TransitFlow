import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PlanJourney from './PlanJourney';
import { useJourneys } from '../hooks/useJourneys';

vi.mock('../hooks/useJourneys', () => ({ useJourneys: vi.fn() }));
vi.mock('../hooks/useLocation', () => ({ useLocations: () => ({ data: [], isLoading: false }) }));

const lastParams = () => vi.mocked(useJourneys).mock.calls.at(-1)[0];

function renderPlan(url = '/plan?from=A&fromName=Berlin%20Hbf&to=B&toName=Hamburg%20Hbf') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <PlanJourney />
    </MemoryRouter>
  );
}

describe('PlanJourney', () => {
  beforeEach(() => {
    vi.mocked(useJourneys).mockReset();
    vi.mocked(useJourneys).mockReturnValue({ data: undefined, isLoading: false, error: null });
  });

  it('searches straight away when the link names both stations', () => {
    renderPlan();
    expect(lastParams()).toMatchObject({ from: 'A', to: 'B' });
  });

  it('searches from a place in the link, with its name', () => {
    renderPlan('/plan?from=44.64866,-63.62055&fromName=Halifax%20Shopping%20Centre&to=B&toName=Mumford');
    expect(lastParams()).toMatchObject({ from: '44.64866,-63.62055', fromName: 'Halifax Shopping Centre', to: 'B' });
  });

  it('says to walk when two places are close and there is no transit trip', () => {
    vi.mocked(useJourneys).mockReturnValue({ data: { journeys: [] }, isLoading: false, error: null });
    renderPlan('/plan?from=44.64866,-63.62055&fromName=Mall&to=44.64832,-63.62125&toName=Terminal');
    expect(screen.getByText(/close together: about 2 min on foot/i)).toBeInTheDocument();
  });

  it('asks for a pick from the list when nothing was picked', () => {
    renderPlan('/plan');
    fireEvent.click(screen.getByRole('button', { name: /search journeys/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/stop, place or address/i);
  });

  it('does not search on its own when the page opens empty', () => {
    renderPlan('/plan');
    expect(lastParams()).toEqual({});
  });

  it('does not search again while the departure time is being edited', () => {
    const { container } = renderPlan();
    const before = lastParams();
    const picker = container.querySelector('input[type="datetime-local"]');
    fireEvent.change(picker, { target: { value: '2026-11-07T15:11' } });
    fireEvent.change(picker, { target: { value: '2026-11-08T15:11' } });
    expect(lastParams()).toBe(before);
  });

  it('searches with the edited time once Search is pressed', () => {
    const { container } = renderPlan();
    const picker = container.querySelector('input[type="datetime-local"]');
    fireEvent.change(picker, { target: { value: '2026-11-08T15:11' } });
    fireEvent.click(screen.getByRole('button', { name: /search journeys/i }));
    // 15:11 in Berlin (CET, UTC+1) is 14:11 UTC.
    expect(lastParams()).toMatchObject({ from: 'A', to: 'B', departure: '2026-11-08T14:11:00.000Z' });
  });
});

describe('PlanJourney — options', () => {
  beforeEach(() => {
    vi.mocked(useJourneys).mockReset();
    vi.mocked(useJourneys).mockReturnValue({ data: undefined, isLoading: false, error: null });
  });

  it('sends mode filters and step-free routing with the next search', () => {
    renderPlan();
    fireEvent.click(screen.getByRole('button', { name: /Bus/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /wheelchair/i }));
    fireEvent.click(screen.getByRole('button', { name: /search journeys/i }));
    const params = lastParams();
    expect(params.accessibility).toBe(true);
    // "Only buses" means every other product is excluded.
    expect(params.products).toMatchObject({ subway: false, suburban: false, regional: false });
    expect(params.products.bus).toBeUndefined();
  });

  it('shows a result per journey with its line and a selectable summary', () => {
    const at = (m) => new Date(Date.now() + m * 60_000).toISOString();
    vi.mocked(useJourneys).mockReturnValue({
      data: {
        journeys: [{
          refreshToken: 'r1',
          duration: 3600,
          legs: [{ tripId: 't', line: { name: 'ICE 1', product: 'nationalExpress' }, origin: { name: 'A' }, destination: { name: 'B' }, plannedDeparture: at(10), departure: at(10), departureDelay: 0, plannedArrival: at(70), arrival: at(70) }],
        }],
      },
      isLoading: false,
      error: null,
    });
    renderPlan();
    const summary = screen.getByRole('button', { name: /direct, via ICE 1/i });
    expect(summary).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Leaves in 10 min/)).toBeInTheDocument();
  });
});
