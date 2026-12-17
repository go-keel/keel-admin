import { shell } from '@/shell';
import { readPreference, writePreference } from './preference';

export type TimeZoneId = string;

export type TimeZoneDefinition = {
  id: TimeZoneId;
  // Omitted: fallbackLabel is shown as is; an auto-added business time zone has no message to point to.
  labelKey?: string;
  fallbackLabel: string;
  // A fixed abbreviation may be declared (e.g. CST / IST); otherwise Intl derives it for the given instant,
  // so America/New_York switches between EST and EDT on its own.
  shortName?: string;
};

const STORAGE_KEY = 'keel_timezone';

const registry = new Map<TimeZoneId, TimeZoneDefinition>([
  [
    'UTC',
    {
      id: 'UTC',
      labelKey: 'timezone.utc',
      fallbackLabel: 'UTC',
      shortName: 'UTC',
    },
  ],
]);

const listeners = new Set<() => void>();
// The user's explicit choice (a localStorage hit or a setTimeZone call), cached for good.
let selectedTimeZone: TimeZoneId | undefined;
// Cache of the derived value (browser derivation or fixed-value check). formatDateTime calls getTimeZone per row
// and cannot rerun Intl each time; registerTimeZones and business time zone updates clear it, otherwise a first
// derivation that happens before them (the login page can trigger one) stays pinned to UTC.
let derivedTimeZone: TimeZoneId | undefined;
// The server-supplied business time zone (configs/app.yaml sys.business_time_zone); written by routes/_app.tsx.
let defaultBusinessTimeZone: TimeZoneId | undefined;
// The business time zone of the URL's context, kept in step by the shell (syncBusinessTimeZone).
let businessTimeZoneOverride: TimeZoneId | undefined;

const effectiveBusinessTimeZone = (): TimeZoneId | undefined =>
  businessTimeZoneOverride ?? defaultBusinessTimeZone;

const rejectedBusinessTimeZones = new Set<TimeZoneId>();

/**
 * The business time zone if Intl accepts it, else `undefined` (warned once per zone). An accepted zone not in the
 * dropdown is added, otherwise the current value shows blank there; a registered one keeps the display name and
 * abbreviation the derived repo gave it.
 */
export const acceptBusinessTimeZone = (
  zone: TimeZoneId,
): TimeZoneId | undefined => {
  if (registry.has(zone)) return zone;
  if (rejectedBusinessTimeZones.has(zone)) return undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
  } catch {
    rejectedBusinessTimeZones.add(zone);
    console.warn(
      `[timezone] business time zone ${zone} is not accepted by Intl; the display time zone does not follow it`,
    );
    return undefined;
  }
  registry.set(zone, { id: zone, fallbackLabel: zone });
  return zone;
};

// Registers extra IANA time zones; id must be a time zone the browser's Intl supports. Derived repos call this in
// web/src/timezones.ts only.
export const registerTimeZones = (...definitions: TimeZoneDefinition[]) => {
  for (const definition of definitions) {
    new Intl.DateTimeFormat('en-US', { timeZone: definition.id });
    registry.set(definition.id, definition);
  }
  derivedTimeZone = undefined;
  for (const listener of listeners) listener();
};

/**
 * Called by the authenticated shell (routes/_app.tsx) when the server's `sys.business_time_zone` arrives. Sets the
 * fallback business time zone without overwriting the one the URL's context maps to.
 * If the zone is not in the dropdown it is added, otherwise the current value shows blank in the dropdown; a
 * registered one is not overwritten, so the display name and abbreviation the derived repo gave it are kept.
 */
export const setDefaultBusinessTimeZone = (zone: TimeZoneId) => {
  if (zone === defaultBusinessTimeZone) return;
  if (!acceptBusinessTimeZone(zone)) return;
  defaultBusinessTimeZone = zone;
  derivedTimeZone = undefined;
  for (const listener of listeners) listener();
};

/**
 * Called by the authenticated shell (routes/_app.tsx) with the current context's business time zone (lib/context.ts,
 * already accepted) on every navigation, before the pages below load, so reads outside React (`getBusinessTimeZone`,
 * the display time zone's fallback) and every request (lib/api.ts) follow the context too; components read it from the
 * context in render. Derived repos never call it: they
 * switch the context (`useSwitchContext`).
 */
export const syncBusinessTimeZone = (zone: TimeZoneId | undefined) => {
  if (zone === businessTimeZoneOverride) return;
  businessTimeZoneOverride = zone;
  derivedTimeZone = undefined;
  for (const listener of listeners) listener();
};

/**
 * The business time zone the current context maps to, or `undefined` when it maps to none and the server's default
 * applies. Sent with every request (lib/api.ts) so the server converts business days the same way.
 */
export const getContextBusinessTimeZone = (): TimeZoneId | undefined =>
  businessTimeZoneOverride;

/** The server's business time zone alone, or UTC; `useBusinessTimeZone` uses it when the context maps to none. */
export const getServerBusinessTimeZone = (): TimeZoneId =>
  defaultBusinessTimeZone ?? 'UTC';

/**
 * Active business time zone: the one the URL's context maps to (`syncBusinessTimeZone`), falling back to the
 * server-supplied default (`setDefaultBusinessTimeZone`), or UTC when neither has been written or accepted by Intl.
 * Components read it through `useBusinessTimeZone`: a synchronous read that never suspends. It is not read from the
 * query cache; that copy only serves the shell's own fetching.
 */
export const getBusinessTimeZone = (): TimeZoneId =>
  effectiveBusinessTimeZone() ?? 'UTC';

export const listTimeZones = (): TimeZoneDefinition[] => [...registry.values()];

// The browser time zone is used only on a registry hit: the built-in UTC, zones registered with registerTimeZones
// and the auto-added business time zone all count as hits;
// everything else (including Intl being unavailable) falls through to the next tier.
const browserTimeZone = (): TimeZoneId | undefined => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && registry.has(zone) ? zone : undefined;
  } catch {
    return undefined;
  }
};

// A fixed time zone skips the registry: the registry governs what the dropdown offers, and the fixed mode has no
// dropdown; requiring it would also hit the ordering problem that registerTimeZones is a runtime call while shell
// is a build-time constant.
// Only check that Intl accepts it and fall back to UTC if not; otherwise formatDateTime would throw on every row.
const resolveFixedTimeZone = (zone: TimeZoneId): TimeZoneId => {
  if (derivedTimeZone) return derivedTimeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    derivedTimeZone = zone;
  } catch {
    console.warn(
      `[shell] fixed time zone ${zone} is not accepted by Intl; falling back to UTC`,
    );
    derivedTimeZone = 'UTC';
  }
  return derivedTimeZone;
};

export const getTimeZone = (): TimeZoneId => {
  // The fixed mode beats everything: the user's choice and browser derivation are ignored.
  if (shell.timeZone.state === 'fixed') {
    return resolveFixedTimeZone(shell.timeZone.value);
  }
  if (selectedTimeZone && registry.has(selectedTimeZone)) {
    return selectedTimeZone;
  }
  if (typeof window === 'undefined') return 'UTC';
  const stored = readPreference(STORAGE_KEY);
  if (stored && registry.has(stored)) {
    selectedTimeZone = stored;
    return stored;
  }
  if (derivedTimeZone) return derivedTimeZone;
  // When nobody has chosen, look at the derived repo's default first; it beats browser derivation, otherwise
  // configuring it would have no effect. Unlike fixed, default must be in the registry: it is a dropdown item, and
  // a default that cannot be selected only makes the dropdown show blank.
  const preferred = shell.timeZone.default;
  if (preferred) {
    if (registry.has(preferred)) {
      derivedTimeZone = preferred;
      return derivedTimeZone;
    }
    console.warn(
      `[shell] default time zone ${preferred} is not registered; deriving from the browser time zone`,
    );
  }
  // If the browser zone is not recognised, follow the business time zone; it arrives after sign-in, and until then
  // the fallback is UTC (the login page shows no times).
  derivedTimeZone = browserTimeZone() ?? effectiveBusinessTimeZone() ?? 'UTC';
  return derivedTimeZone;
};

export const setTimeZone = (timeZone: TimeZoneId) => {
  // The fixed mode is hard: configuration decides, and a switcher the business side builds itself has no effect.
  if (shell.timeZone.state === 'fixed') return;
  if (!registry.has(timeZone)) return;
  selectedTimeZone = timeZone;
  writePreference(STORAGE_KEY, timeZone);
  for (const listener of listeners) listener();
};

export const subscribeTimeZone = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const dateTimeFormatter = (timeZone: TimeZoneId) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

// Returns the UTC offset of the given IANA time zone at the current instant; it changes with the date in DST regions.
export const formatTimeZoneOffset = (
  timeZone: TimeZoneId,
  at: Date = new Date(),
): string => {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value;
  if (!name || name === 'GMT') return 'UTC+00:00';
  return name.replace(/^GMT/, 'UTC');
};

export const formatTimeZoneShortName = (
  timeZone: TimeZoneId,
  at: Date = new Date(),
): string => {
  const configured = registry.get(timeZone)?.shortName;
  if (configured) return configured;
  return (
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    })
      .formatToParts(at)
      .find((part) => part.type === 'timeZoneName')?.value ??
    formatTimeZoneOffset(timeZone, at)
  );
};

/** Placeholder when there is no time to show. Exported so DateTimeText can recognise it and add no zone label. */
export const EMPTY_TIME = '-';

export const formatDateTime = (
  value: string | number | Date | undefined | null,
  timeZone: TimeZoneId = getTimeZone(),
): string => {
  if (value === undefined || value === null || value === '') return EMPTY_TIME;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = Object.fromEntries(
    dateTimeFormatter(timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
};
