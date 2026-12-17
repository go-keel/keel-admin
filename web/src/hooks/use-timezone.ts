import { useSyncExternalStore } from 'react';
import { useCurrentContext } from '@/hooks/use-current-context';
import {
  getServerBusinessTimeZone,
  getTimeZone,
  subscribeTimeZone,
  type TimeZoneId,
} from '@/lib/timezone';

export const useTimeZone = (): TimeZoneId =>
  useSyncExternalStore(subscribeTimeZone, getTimeZone, getTimeZone);

/**
 * Business time zone: the one the URL's context maps to (web/src/features.ts), else the server's, seeded when entering
 * the auth shell (routes/_app.tsx). Read from the URL in the same render as the page, so a context switch never shows
 * a page with the new context in the old zone. Not read by suspending on the query cache: components that show times
 * often appear only in tooltips and dialogs, and once the cached copy is evicted the next read would suspend the page.
 */
export const useBusinessTimeZone = (): TimeZoneId => {
  const server = useSyncExternalStore(
    subscribeTimeZone,
    getServerBusinessTimeZone,
    getServerBusinessTimeZone,
  );
  return useCurrentContext().businessTimeZone ?? server;
};

/** Which time zone to read, write and display in: `display` is the header's display time zone (default), `business` is
 * the business time zone. */
export const useZone = (
  zone: 'display' | 'business' = 'display',
): TimeZoneId => {
  const display = useTimeZone();
  const business = useBusinessTimeZone();
  return zone === 'business' ? business : display;
};
