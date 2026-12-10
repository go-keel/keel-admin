import { shell, type ThemePresetId, themePresets } from '@/shell';
import {
  readPreference,
  resolveShellControl,
  writePreference,
} from './preference';

/**
 * Two axes switchable at runtime: color mode and appearance preset. Both live in localStorage rather than user
 * settings: the login page must render correctly before the profile arrives, when account-bound settings are not yet
 * available.
 *
 * They land on <html class="dark"> (Tailwind's dark variant) and
 * <html data-theme-preset="…"> (the selector of styles/presets/*.css).
 */
export type ColorMode = 'light' | 'dark' | 'system';

const MODE_KEY = 'keel_color_mode';
const PRESET_KEY = 'keel_theme_preset';

const DEFAULT_PRESET: ThemePresetId = themePresets[0]?.id ?? 'admiralty';

const isColorMode = (value: unknown): value is ColorMode =>
  value === 'light' || value === 'dark' || value === 'system';

const isRegisteredPreset = (id: unknown): id is ThemePresetId =>
  typeof id === 'string' && themePresets.some((p) => p.id === id);

/**
 * Stored value → color mode. The fixed mode beats everything; when nobody has chosen, the derived repo's default is
 * used, and without one it falls to system (follow the OS).
 */
export const resolveColorMode = (stored: string | null): ColorMode =>
  resolveShellControl(shell.colorMode, stored, {
    isValid: isColorMode,
    fallback: 'system',
    label: 'colorMode',
  });

/** Color mode + system preference → whether it is dark right now. */
export const isDarkMode = (mode: ColorMode, prefersDark: boolean): boolean =>
  mode === 'system' ? prefersDark : mode === 'dark';

/**
 * Stored value → preset id. The fixed mode wins; when nobody has chosen, the derived repo's default is used. An
 * unregistered id (whether from storage, default or the fixed value) falls back to the first registered entry.
 *
 * **An unregistered fixed value or default warns** (like time zones): the preset id is the selector written into
 * `<html data-theme-preset>`, so one misspelt letter means no CSS matches and the whole appearance fails silently.
 */
export const resolveThemePreset = (stored: string | null): ThemePresetId =>
  resolveShellControl(shell.themePreset, stored, {
    isValid: isRegisteredPreset,
    fallback: DEFAULT_PRESET,
    label: 'appearance preset',
  });

const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

let colorMode = resolveColorMode(readPreference(MODE_KEY));
let themePreset = resolveThemePreset(readPreference(PRESET_KEY));

const prefersDarkQuery = (): MediaQueryList | undefined =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : undefined;

const apply = () => {
  const root = document.documentElement;
  root.classList.toggle(
    'dark',
    isDarkMode(colorMode, prefersDarkQuery()?.matches ?? false),
  );
  root.dataset.themePreset = themePreset;
  // Browser-drawn parts such as form controls and scrollbars follow it; otherwise dark mode shows white scrollbars.
  root.style.colorScheme = root.classList.contains('dark') ? 'dark' : 'light';
};

export const getColorMode = (): ColorMode => colorMode;

/**
 * Whether it is actually dark right now. The standalone `ColorModeToggle` on `/login` and `/403` uses this rather than
 * `colorMode`: when nobody has chosen, `colorMode` is `'system'`, and the toggle flips relative to the resolved OS side.
 */
export const getIsDark = (): boolean =>
  isDarkMode(colorMode, prefersDarkQuery()?.matches ?? false);
export const getThemePreset = (): ThemePresetId => themePreset;

export const setColorMode = (mode: ColorMode): void => {
  if (shell.colorMode.state === 'fixed') return;
  if (!isColorMode(mode)) return;
  colorMode = mode;
  writePreference(MODE_KEY, mode);
  apply();
  emit();
};

export const setThemePreset = (preset: ThemePresetId): void => {
  if (shell.themePreset.state === 'fixed') return;
  if (!themePresets.some((p) => p.id === preset)) return;
  themePreset = preset;
  writePreference(PRESET_KEY, preset);
  apply();
  emit();
};

export const subscribeTheme = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Called once at the entry point: writes the initial class/attribute and follows OS color-scheme changes. */
export const initTheme = (): void => {
  apply();
  prefersDarkQuery()?.addEventListener('change', () => {
    if (colorMode !== 'system') return;
    apply();
    emit();
  });
};
