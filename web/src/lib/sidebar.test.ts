import { afterEach, describe, expect, it, vi } from 'vitest';
import { shell } from '@/shell';
import { type NavMode, resolveNavMode } from './sidebar';

afterEach(() => {
  shell.navMode = { state: 'auto', default: 'single' };
  localStorage.clear();
});

describe('navigation mode resolution', () => {
  it('defaults to single when nobody has chosen and no default is specified', () => {
    shell.navMode = { state: 'auto' };
    expect(resolveNavMode(null)).toBe('single');
  });

  it('recognises stored valid values', () => {
    expect(resolveNavMode('single')).toBe('single');
    expect(resolveNavMode('dual')).toBe('dual');
  });

  it('falls back silently on an invalid stored value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveNavMode('top-bar')).toBe('single');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('uses default before a user choice, and yields once the user chooses', () => {
    shell.navMode = { state: 'auto', default: 'dual' };
    expect(resolveNavMode(null)).toBe('dual');
    expect(resolveNavMode('single')).toBe('single');
  });

  it('fixed overrides any stored preference', () => {
    shell.navMode = { state: 'fixed', value: 'dual' };
    expect(resolveNavMode('single')).toBe('dual');
  });

  it('warns and falls back when default or fixed is invalid', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    shell.navMode = { state: 'auto', default: 'invalid' as NavMode };
    expect(resolveNavMode(null)).toBe('single');
    shell.navMode = { state: 'fixed', value: 'invalid' as NavMode };
    expect(resolveNavMode('dual')).toBe('single');
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
