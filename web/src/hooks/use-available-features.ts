import { useSyncExternalStore } from 'react';
import {
  type AvailableFeatures,
  getAvailableFeatures,
  subscribeAvailableFeatures,
} from '@/lib/availability';

/** The available features (lib/availability.ts), re-rendering when the derived repo sets a new set. */
export const useAvailableFeatures = (): AvailableFeatures =>
  useSyncExternalStore(subscribeAvailableFeatures, getAvailableFeatures);
