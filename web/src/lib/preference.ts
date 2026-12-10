import type { ShellControl } from '@/shell';

/**
 * Read/write access and tri-state resolution for preferences. Preferences are the axes that follow the device and live
 * in browser localStorage (color mode, appearance preset, sidebar layout mode, time zone, language, sidebar collapse),
 * defined in GLOSSARY.md, "The two kinds of choices a person makes".
 *
 * try/catch lives only here: in private mode localStorage may be entirely unavailable (reading throws); an unreadable
 * value counts as "never stored" and resolution continues, and a failed write must not undo this switch: it takes
 * effect on this page as usual, only another device / the next visit gets the resolved value. With one copy per axis,
 * this convention relied on memory alone. Other localStorage state (the permission preview, lib/preview.ts) goes through
 * these functions too, for the same reason.
 */
export const readPreference = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const writePreference = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Without persistence, the change still takes effect on this page immediately.
  }
};

export const removePreference = (key: string): void => {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing stored can be removed either; the caller's state change stands.
  }
};

/**
 * Resolves a tri-state `ShellControl<T>` (`fixed` -> valid `stored` -> `default` -> `resolveUnset` / `fallback`).
 * Invalid build-time `fixed` or `default` values warn once so misconfigurations never fail silently; invalid stored
 * values fall back silently since they may come from older versions.
 */
export function resolveShellControl<T>(
  control: ShellControl<T>,
  stored: string | null,
  opts: {
    isValid: (v: unknown) => v is T;
    fallback: T;
    label: string;
    parseStored?: (raw: string) => T | undefined;
    resolveUnset?: () => T;
  },
): T {
  const { isValid, fallback, label, parseStored, resolveUnset } = opts;
  if (control.state === 'fixed') {
    if (isValid(control.value)) return control.value;
    console.warn(
      `[shell] fixed ${label} ${String(control.value)} is invalid; falling back to ${String(fallback)}`,
    );
    return fallback;
  }
  if (stored !== null) {
    const parsed = parseStored
      ? parseStored(stored)
      : isValid(stored)
        ? stored
        : undefined;
    if (parsed !== undefined) return parsed;
  }
  if (control.default !== undefined) {
    if (isValid(control.default)) return control.default;
    console.warn(
      `[shell] default ${label} ${String(control.default)} is invalid; falling back to ${String(fallback)}`,
    );
  }
  return resolveUnset ? resolveUnset() : fallback;
}
