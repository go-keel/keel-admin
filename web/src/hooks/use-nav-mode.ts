import { useSyncExternalStore } from 'react';
import { getNavMode, type NavMode, subscribeNavMode } from '@/lib/sidebar';

export const useNavMode = (): NavMode =>
  useSyncExternalStore(subscribeNavMode, getNavMode, getNavMode);
