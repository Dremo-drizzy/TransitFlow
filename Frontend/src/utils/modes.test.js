import { describe, it, expect } from 'vitest';
import { modeColor, legProduct, mainProduct, withAlpha, MODES } from './modes';

describe('modes', () => {
  it('gives every product the app filters by its own colour', () => {
    for (const p of ['nationalExpress', 'national', 'regional', 'suburban', 'subway', 'tram', 'bus', 'ferry']) {
      expect(modeColor(p)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('falls back to amber for an unknown product rather than nothing', () => {
    expect(modeColor('hovercraft')).toBe('#ffb302');
  });

  it('reads a walking leg as walk and a riding leg by its line product', () => {
    expect(legProduct({ walking: true })).toBe('walk');
    expect(legProduct({ line: { product: 'suburban' } })).toBe('suburban');
  });

  it('picks the biggest mode a stop serves', () => {
    expect(mainProduct(['bus', 'suburban', 'tram'])).toBe('suburban');
    expect(mainProduct([])).toBeUndefined();
  });

  it('builds rgba from hex', () => {
    expect(withAlpha('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
    expect(withAlpha(MODES.walk.color, 1)).toMatch(/^rgba\(/);
  });
});

describe('modeName', () => {
  it('uses Canadian names in Canada and German ones in Germany', async () => {
    const { modeName } = await import('./modes');
    expect(modeName('subway', 'ca')).toBe('Metro');
    expect(modeName('subway', 'de')).toBe('U-Bahn');
    expect(modeName('bus', 'ca')).toBe('Bus');
  });
});
