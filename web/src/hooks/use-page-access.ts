import { useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useCurrentContext } from '@/hooks/use-current-context';
import { useProfile } from '@/hooks/use-profile';
import { type PageAccess, pageAccess } from '@/lib/page-access';
import { routeLayersOf } from '@/lib/route-meta';

/**
 * Page access for the current user and available features (lib/page-access.ts). Call it once at the component's top
 * level and use `canOpen(path)` inside loops.
 */
export const usePageAccess = (): PageAccess => {
  const profile = useProfile();
  const features = useCurrentContext().availableFeatures;
  const router = useRouter();
  return useMemo(
    () => pageAccess(profile, features, (path) => routeLayersOf(router, path)),
    [profile, features, router],
  );
};
