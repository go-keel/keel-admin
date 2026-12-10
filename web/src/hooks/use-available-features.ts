import { useQuery } from '@tanstack/react-query';
import { availableFeaturesQuery } from '@/features';
import {
  type AvailableFeatures,
  availableFeaturesOptions,
} from '@/lib/availability';

/** Stands in when no query is configured: never runs, so the answer is always "no restriction". */
const none = {
  queryKey: ['sys', 'available-features', 'none'],
  queryFn: async (): Promise<AvailableFeatures> => null,
  enabled: false,
};

/**
 * The available features (lib/availability.ts), re-rendering when the derived repo's query gives a new set. The shell
 * has already awaited it, so data is present inside the shell.
 */
export const useAvailableFeatures = (): AvailableFeatures =>
  useQuery(
    availableFeaturesQuery
      ? availableFeaturesOptions(availableFeaturesQuery)
      : none,
  ).data ?? null;
