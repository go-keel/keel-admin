// type-only: lib/locale.ts, lib/timezone.ts and lib/theme.ts import shell in turn, so a value import would create a
// runtime import cycle.

import type { SupportedLocale } from '@/lib/locale';
import type { NavMode } from '@/lib/sidebar';
import type { ColorMode } from '@/lib/theme';
import type { TimeZoneId } from '@/lib/timezone';

/**
 * The three states of a shell control:
 * - auto: render the switch; the value follows the manual choice, then default, then what the browser implies
 *   (the time zone falls back to the server's business time zone when the browser's is not recognised);
 * - hidden: do not render the switch; value resolution works as usual, so a derived repo can drive it with its own
 *   component;
 * - fixed: lock to value, ignoring the manual choice, default and the browser; the switch is not rendered.
 *
 * `default` is the starting point **before anyone has chosen**, not a fallback: it comes before the browser, otherwise
 * a derived repo's default would be overridden by the browser language/time zone, as if never written. An invalid
 * default (an unregistered time zone or preset) falls back by its own rules with a warning, like an invalid fixed.
 *
 * An object rather than a flat 'auto' | 'hidden' | T: TimeZoneId is only an alias of string, so a flat union would
 * collapse to string as a whole, and a misspelt 'auto' would raise no error but silently become "fixed to a nonexistent
 * time zone".
 */
export type ShellControl<T> =
  | { state: 'auto' | 'hidden'; default?: T }
  | { state: 'fixed'; value: T };

/** Registry of appearance presets: adding a preset = adding a styles/presets/*.css + an @import in index.css + one line
here. All three are inside assembly seams, none touches the kernel.
 */
export type ThemePresetId = string;

export type ThemePresetDef = {
  /** The value written to <html data-theme-preset>, matching the selector in the CSS file */
  id: ThemePresetId;
  /** Name shown in the dropdown. Preset names are proper names, not i18n resources */
  label: string;
  /** Optional `[rail/primary, accent, surface]` preview colors for the Appearance menu; derived repos may omit it. */
  swatch?: readonly [string, string, string];
};

/**
 * The single source of switches for a derived repo to customise the shell. Only "switches decided by the deployment",
 * no logic.
 *
 * Build-time constants: changing them needs a rebuild of the SPA (make build-web), not a hot change by ops. A
 * deliberate trade-off: a purely frontend look is not worth a server-side config delivery path.
 *
 * **The permission preview in the header bar is not here**, and deliberately has no switch: it always checks root and
 * is the kernel's own debugging entry, not appearance. A "hide" switch would be an option "make root unable to see a
 * power it has", which solves no deployment problem.
 */
type ShellConfig = {
  /**
   * Header bar time zone dropdown. fixed is hard: setTimeZone stops working too, and a derived repo's own component
   * cannot change it. value need not be in the registry (the registry governs what the dropdown offers, and fixed has
   * no dropdown), but Intl must accept it, otherwise the first read falls back to UTC with a warning.
   */
  timeZone: ShellControl<TimeZoneId>;

  /** Language dropdown in the header bar, login page, and /403. fixed locks i18next's initial language and Accept-Language. */
  locale: ShellControl<SupportedLocale>;

  /** Color mode. When fixed, setColorMode stops working and <html class="dark"> follows the fixed value. */
  colorMode: ShellControl<ColorMode>;

  /** Appearance preset. When fixed, setThemePreset stops working. */
  themePreset: ShellControl<ThemePresetId>;

  /**
   * Sidebar navigation mode:
   * - 'single': classic 232px single-column grouped tree sidebar (default; best for small/medium admins)
   * - 'dual': 68px labeled primary rail + collapsible 224px secondary panel (best for large multi-domain admins)
   * Follows the same auto / hidden / fixed tri-state as the other shell axes.
   */
  navMode: ShellControl<NavMode>;

  /**
   * Layout constants. The fixed frame architecture is Left sidebar + Right column (Top header bar + Bottom content
   * area); sidebar layout mode is controlled by navMode, and layout governs header stickiness and content max width.
   */
  layout: {
    /** Whether the header bar sticks to the top */
    stickyHeader: boolean;
    /** Whether the content area is full width; false centres it at a limited width */
    contentFullWidth: boolean;
  };
};

export const themePresets: readonly ThemePresetDef[] = [
  {
    id: 'admiralty',
    label: 'Admiralty',
    swatch: ['#102a43', '#e8743b', '#f8fafc'],
  },
  {
    id: 'compact-slate',
    label: 'Compact Slate',
    swatch: ['#1e3a5f', '#3b6cb7', '#f1f5f9'],
  },
];

export const shell: ShellConfig = {
  timeZone: { state: 'auto' },
  locale: { state: 'auto' },
  colorMode: { state: 'auto', default: 'system' },
  themePreset: { state: 'auto' },
  navMode: { state: 'auto', default: 'single' },
  layout: {
    stickyHeader: true,
    contentFullWidth: true,
  },
};
