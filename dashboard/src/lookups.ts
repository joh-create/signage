import { api } from './api';
import { useAsync } from './hooks';
import type { Group, Venue } from './types';

export interface Lookups { venues: Venue[]; groups: Group[] }

/** Loads venues and groups used by filters and selects. */
export function useLookups() {
  const state = useAsync<Lookups>(async () => {
    const [v, g] = await Promise.all([api.venues(), api.groups()]);
    return { venues: v.items, groups: g.items };
  }, []);
  return { ...state, lookups: state.data ?? { venues: [], groups: [] } };
}
