import { describe, expect, it, vi } from 'vitest';
import { resolveShellControl } from './preference';

type Mode = 'a' | 'b';
const isMode = (v: unknown): v is Mode => v === 'a' || v === 'b';

describe('resolveShellControl', () => {
  it('resolves fixed -> stored -> default -> unset/fallback in priority order', () => {
    expect(
      resolveShellControl({ state: 'fixed', value: 'b' }, 'a', {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('b');

    expect(
      resolveShellControl({ state: 'auto', default: 'b' }, 'a', {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('a');

    expect(
      resolveShellControl({ state: 'auto', default: 'b' }, null, {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('b');

    expect(
      resolveShellControl({ state: 'hidden' }, null, {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
        resolveUnset: () => 'b',
      }),
    ).toBe('b');
  });

  it('ignores invalid stored values silently, while warning on invalid build-time fixed or default', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      resolveShellControl({ state: 'auto' }, 'stale', {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('a');
    expect(warn).not.toHaveBeenCalled();

    expect(
      resolveShellControl({ state: 'auto', default: 'bad' as Mode }, null, {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('a');
    expect(
      resolveShellControl({ state: 'fixed', value: 'bad' as Mode }, 'b', {
        isValid: isMode,
        fallback: 'a',
        label: 'mode',
      }),
    ).toBe('a');
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
