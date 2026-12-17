import { describe, expect, it, vi } from 'vitest';
import { contextOf as kernelContextOf } from './context';

type Data = { sites: Record<string, { features: string[]; zone: string }> };

// The seam as a derived repo with a site switcher fills it: the sites come from the context data.
const seam = vi.hoisted(() => ({
  features: vi.fn((context: { site?: string }, data?: Data) =>
    data ? (data.sites[context.site ?? '']?.features ?? []) : null,
  ),
  zone: vi.fn(
    (context: { site?: string }, data?: Data) =>
      data?.sites[context.site ?? '']?.zone,
  ),
}));

vi.mock('@/features', () => ({
  contextParams: ['site'],
  loadContextData: null,
  availableFeatures: seam.features,
  businessTimeZone: seam.zone,
}));

// The baseline's ContextData is `never`; the mocked seam above has data, so call the kernel with it.
const contextOf = kernelContextOf as (
  search: Record<string, unknown>,
  data: Data | undefined,
) => ReturnType<typeof kernelContextOf>;

const data = (): Data => ({
  sites: {
    b: { features: ['sms'], zone: 'Asia/Tokyo' },
    bad: { features: [], zone: 'Nowhere/Nothing' },
  },
});

describe('current context from the URL and the context data', () => {
  it('keeps only the declared parameters with string values, and maps them through the seam with the data', () => {
    const d = data();
    expect(contextOf({ site: 'b', page: 2, other: 'x' }, d)).toEqual({
      context: { site: 'b' },
      data: d,
      availableFeatures: ['sms'],
      businessTimeZone: 'Asia/Tokyo',
    });
    expect(contextOf({ site: 7 }, d).context).toEqual({});
  });

  it('runs the seam once per context and data, and returns the same object for them', () => {
    const d = data();
    seam.features.mockClear();
    const first = contextOf({ site: 'b', page: 1 }, d);
    expect(contextOf({ site: 'b', page: 2 }, d)).toBe(first);
    expect(seam.features).toHaveBeenCalledTimes(1);
  });

  it('alternating between two contexts, as during a switch, keeps each object and does not rerun the seam', () => {
    const d = data();
    const a = contextOf({ site: 'p' }, d);
    const b = contextOf({ site: 'b' }, d);
    seam.features.mockClear();
    expect(contextOf({ site: 'p' }, d)).toBe(a);
    expect(contextOf({ site: 'b' }, d)).toBe(b);
    expect(seam.features).not.toHaveBeenCalled();
  });

  it('recomputes once the data arrives, and for the next sign-in its new data', () => {
    const before = contextOf({ site: 'b' }, undefined);
    expect(before.availableFeatures).toBeNull();
    const first = contextOf({ site: 'b' }, data());
    expect(first.availableFeatures).toEqual(['sms']);
    // The next user's data is a new object with other sites: nothing computed for the first is reused.
    const next = contextOf({ site: 'b' }, { sites: {} });
    expect(next.availableFeatures).toEqual([]);
    expect(next.businessTimeZone).toBeUndefined();
  });

  it('a zone Intl rejects falls back to the server one', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(contextOf({ site: 'bad' }, data()).businessTimeZone).toBeUndefined();
  });
});
