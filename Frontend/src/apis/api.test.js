import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchLocations, getDepartures, getJourneys, reversePlace } from './api';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('fetchFromApi (exercised via searchLocations)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns parsed JSON on a successful response, with a single fetch call', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse([{ id: '1', name: 'Berlin Hbf' }]));

    const result = await searchLocations('berlin');

    expect(result).toEqual([{ id: '1', name: 'Berlin Hbf' }]);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('passes an AbortSignal on every request', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse([]));

    await searchLocations('berlin');

    const [, options] = globalThis.fetch.mock.calls[0];
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('retries on 429 and succeeds once the upstream recovers, using all 3 attempts', async () => {
    globalThis.fetch
      .mockResolvedValueOnce(jsonResponse(null, 429))
      .mockResolvedValueOnce(jsonResponse(null, 429))
      .mockResolvedValueOnce(jsonResponse([{ id: '1', name: 'Berlin Hbf' }]));

    const promise = searchLocations('berlin');
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toEqual([{ id: '1', name: 'Berlin Hbf' }]);
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('throws a real error instead of returning undefined when every attempt is rate-limited', async () => {
    globalThis.fetch.mockResolvedValue(jsonResponse(null, 429));

    const promise = searchLocations('berlin');
    // Attach the rejection expectation before advancing fake timers, so the
    // rejection is never briefly "unhandled" mid-retry.
    const assertion = expect(promise).rejects.toThrow(/429/);
    await vi.runAllTimersAsync();
    await assertion;

    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('fails immediately on a non-429 4xx without retrying', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse(null, 404));

    await expect(searchLocations('berlin')).rejects.toThrow(/404/);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("surfaces the proxy's own error message instead of a generic status line", async () => {
    globalThis.fetch.mockResolvedValueOnce(
      jsonResponse({ error: 'Origin http://evil.example is not allowed' }, 403)
    );

    await expect(searchLocations('berlin')).rejects.toThrow(
      'Origin http://evil.example is not allowed'
    );
  });

  it('falls back to a generic message when the error body is not JSON', async () => {
    // 502 isn't a 429-or-other-4xx, so it's in the retry bucket — needs the
    // same fake-timer treatment as the 429/503 retry tests above.
    const nonJsonErrorResponse = {
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    };
    globalThis.fetch.mockResolvedValue(nonJsonErrorResponse);

    const promise = searchLocations('berlin');
    const assertion = expect(promise).rejects.toThrow(/502/);
    await vi.runAllTimersAsync();
    await assertion;
  });

  it('retries on a 5xx and eventually rethrows if it never recovers', async () => {
    globalThis.fetch.mockResolvedValue(jsonResponse(null, 503));

    const promise = searchLocations('berlin');
    const assertion = expect(promise).rejects.toThrow(/503/);
    await vi.runAllTimersAsync();
    await assertion;

    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('retries on a network error and eventually rethrows the original error', async () => {
    globalThis.fetch.mockRejectedValue(new Error('network down'));

    const promise = searchLocations('berlin');
    const assertion = expect(promise).rejects.toThrow('network down');
    await vi.runAllTimersAsync();
    await assertion;

    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('attaches the real HTTP status to the thrown error, not just the message', async () => {
    // The message wording differs between our own rate limiter and a
    // passed-through upstream error, so callers need error.status to
    // reliably detect a 429 rather than pattern-matching text. Every
    // attempt needs a mocked response — a 429 retries all 3 times.
    globalThis.fetch.mockResolvedValue(jsonResponse({ error: 'Too many requests. Slow down.' }, 429));

    const promise = searchLocations('berlin');
    const assertion = expect(promise).rejects.toMatchObject({ status: 429 });
    await vi.runAllTimersAsync();
    await assertion;
  });
});

describe('getDepartures', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults duration to 60 when called with no options at all', async () => {
    // useDepartures(stopId) with no second argument passes options = {} —
    // a default on getDepartures' own `options` PARAMETER never fires in
    // that case, since the argument isn't actually omitted, just empty.
    globalThis.fetch.mockResolvedValueOnce(jsonResponse({ departures: [] }));

    await getDepartures('8011160');

    const [calledUrl] = globalThis.fetch.mock.calls[0];
    const url = new URL(calledUrl, 'http://localhost');
    expect(url.searchParams.get('duration')).toBe('60');
  });

  it('URL-encodes the stop id, which is a long feed-prefixed string with colons', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse({ departures: [] }));

    await getDepartures('at-Railway_de:11000:900003200:1:51/x');

    const [calledUrl] = globalThis.fetch.mock.calls[0];
    expect(calledUrl).toContain('/stops/at-Railway_de%3A11000%3A900003200%3A1%3A51%2Fx/departures');
  });

  it('does not send any product filter params by default', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse({ departures: [] }));

    await getDepartures('8011160', { duration: 60 });

    const [calledUrl] = globalThis.fetch.mock.calls[0];
    expect(calledUrl).not.toContain('bus');
    expect(calledUrl).not.toContain('tram');
  });

  it('sends only the excluded product types as false, omitting everything else', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse({ departures: [] }));

    await getDepartures('8011160', { duration: 60, bus: false, tram: false, nationalExpress: true });

    const [calledUrl] = globalThis.fetch.mock.calls[0];
    const url = new URL(calledUrl, 'http://localhost');
    expect(url.searchParams.get('bus')).toBe('false');
    expect(url.searchParams.get('tram')).toBe('false');
    // true isn't a real API value — only explicit `false` should ever be sent.
    expect(url.searchParams.has('nationalExpress')).toBe(false);
  });
});

describe('places and addresses', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse({ journeys: [] }));
  });
  afterEach(() => vi.restoreAllMocks());

  const lastUrl = () => new URL(globalThis.fetch.mock.calls.at(-1)[0], 'http://x');

  it('asks for stops only when told to', async () => {
    await searchLocations('Mumford', { region: 'ca' });
    expect(lastUrl().searchParams.has('kind')).toBe(false);
    await searchLocations('Mumford', { region: 'ca', stopsOnly: true });
    expect(lastUrl().searchParams.get('kind')).toBe('stop');
  });

  it('sends a place name with a "lat,lon" end, never with a stop id', async () => {
    await getJourneys({ from: '44.64866,-63.62055', fromName: 'Halifax Shopping Centre', to: 'stop-1', toName: 'Mumford' });
    const url = lastUrl();
    expect(url.searchParams.get('fromName')).toBe('Halifax Shopping Centre');
    expect(url.searchParams.has('toName')).toBe(false);
  });

  it('looks up a point on the map by its position', async () => {
    globalThis.fetch.mockResolvedValueOnce(jsonResponse({ name: '1333 South Park Street' }));
    await expect(reversePlace({ lat: 44.640923, lon: -63.578501 })).resolves.toEqual({ name: '1333 South Park Street' });
    expect(lastUrl().pathname).toMatch(/\/places\/reverse$/);
    expect(lastUrl().searchParams.get('at')).toBe('44.64092,-63.57850');
  });
});
