import { describe, expect, it, vi } from 'vitest';
import { contextOf } from './context';

// The seam as a derived repo with a site switcher fills it.
const seam = vi.hoisted(() => ({
  features: vi.fn((context: { site?: string }) =>
    context.site === 'b' ? ['sms'] : null,
  ),
  zone: vi.fn(
    (context: { site?: string }) =>
      ({ b: 'Asia/Tokyo', bad: 'Nowhere/Nothing' })[context.site ?? ''],
  ),
}));

vi.mock('@/features', () => ({
  contextParams: ['site'],
  availableFeatures: seam.features,
  businessTimeZone: seam.zone,
}));

describe('current context from the URL', () => {
  it('keeps only the declared parameters with string values, and maps them through the seam', () => {
    const current = contextOf({ site: 'b', page: 2, other: 'x' });
    expect(current).toEqual({
      context: { site: 'b' },
      availableFeatures: ['sms'],
      businessTimeZone: 'Asia/Tokyo',
    });
    expect(contextOf({ site: 7 }).context).toEqual({});
  });

  it('runs the seam once per context and returns the same object for it', () => {
    seam.features.mockClear();
    const first = contextOf({ site: 'x', page: 1 });
    expect(contextOf({ site: 'x', page: 2 })).toBe(first);
    expect(seam.features).toHaveBeenCalledTimes(1);
  });

  it('alternating between two contexts, as during a switch, keeps each object and does not rerun the seam', () => {
    const a = contextOf({ site: 'p' });
    const b = contextOf({ site: 'q' });
    seam.features.mockClear();
    expect(contextOf({ site: 'p' })).toBe(a);
    expect(contextOf({ site: 'q' })).toBe(b);
    expect(seam.features).not.toHaveBeenCalled();
  });

  it('a zone Intl rejects falls back to the server one', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(contextOf({ site: 'bad' }).businessTimeZone).toBeUndefined();
    expect(contextOf({}).businessTimeZone).toBeUndefined();
  });
});
