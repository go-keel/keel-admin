/**
 * Sidebar collapse state and navigation layout mode are **preferences**: they follow the device and live in
 * localStorage (defined in GLOSSARY.md, "The two kinds of choices a person makes").
 */
import { shell } from '@/shell';
import {
  readPreference,
  resolveShellControl,
  writePreference,
} from './preference';

const KEY = 'keel_sidebar_open';
const NAV_MODE_KEY = 'keel_nav_mode';

export type NavMode = 'dual' | 'single';

const DEFAULT_NAV_MODE: NavMode = 'single';

const isNavMode = (value: unknown): value is NavMode =>
  value === 'dual' || value === 'single';

/** Expanded by default: someone arriving for the first time should see the menu first. */
export function getSidebarOpen(): boolean {
  return readPreference(KEY) !== 'false';
}

export function setSidebarOpen(open: boolean): void {
  writePreference(KEY, String(open));
}

/**
 * Stored value -> navigation mode. A fixed value in shell.ts beats everything; when nobody has chosen, the derived
 * repo's default is used, falling back to 'single'. Invalid build-time values warn once just like theme presets.
 */
export const resolveNavMode = (stored: string | null): NavMode =>
  resolveShellControl(shell.navMode, stored, {
    isValid: isNavMode,
    fallback: DEFAULT_NAV_MODE,
    label: 'navMode',
  });

const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

let navMode: NavMode = resolveNavMode(readPreference(NAV_MODE_KEY));

export const getNavMode = (): NavMode => navMode;

export const setNavMode = (mode: NavMode): void => {
  if (shell.navMode.state === 'fixed') return;
  if (!isNavMode(mode)) return;
  navMode = mode;
  writePreference(NAV_MODE_KEY, mode);
  emit();
};

export const subscribeNavMode = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
