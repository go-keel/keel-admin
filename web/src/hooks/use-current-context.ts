import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback } from 'react';
import type { Context } from '@/features';
import { type CurrentContext, contextOf } from '@/lib/context';

/** The current context and what it maps to (lib/context.ts), re-rendering when the context in the URL changes. */
export const useCurrentContext = (): CurrentContext =>
  useRouterState({ select: (s) => contextOf(s.location.search) });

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
