import { useQuery } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback } from 'react';
import type { Context } from '@/features';
import {
  type CurrentContext,
  contextDataQuery,
  contextOf,
} from '@/lib/context';

/**
 * The current context, its context data and what they map to (lib/context.ts), re-rendering when the context in the
 * URL or the data changes. It only reads the data the shell loaded (never fetches it), so it also works outside the
 * shell, where the data is `undefined`.
 */
export const useCurrentContext = (): CurrentContext => {
  const { data } = useQuery({ ...contextDataQuery, enabled: false });
  return useRouterState({ select: (s) => contextOf(s.location.search, data) });
};

/**
 * Switches the context in this tab: one navigation to the current page with the new context parameters. The shell
 * judges the page under the new context before rendering it and goes home if it is unavailable, so a switcher calls
 * only this; it never resets queries itself.
 */
export function useSwitchContext(): (next: Context) => Promise<void> {
  const navigate = useNavigate();
  return useCallback(
    (next: Context) =>
      navigate({
        to: '.',
        // Typed per route by the router, but a switcher runs on every page: the context keys are declared on _app.
        search: ((prev: Record<string, unknown>) => ({
          ...prev,
          ...next,
        })) as never,
      }),
    [navigate],
  );
}
