import { useCallback, useEffect, useState } from 'react';
import type { OpportunityFilter } from '../../shared/ipc';
import type { Opportunity } from '../../shared/opportunity';

export interface DashboardData {
  feed: Opportunity[];
  openItems: Opportunity[];
  allItems: Opportunity[];
}

const EMPTY: DashboardData = { feed: [], openItems: [], allItems: [] };

/**
 * Loads the filtered feed plus unfiltered open/all sets for dashboard
 * sections and stats, all through the preload bridge (Engine search).
 */
export function useOpportunities(filter: OpportunityFilter) {
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filterKey = JSON.stringify(filter);

  const load = useCallback(
    async (isCancelled: () => boolean): Promise<void> => {
      const bridge = window.moneyOS;
      if (!bridge) {
        if (!isCancelled()) {
          setData(EMPTY);
          setLoading(false);
        }
        return;
      }
      if (!isCancelled()) {
        setLoading(true);
      }
      try {
        const parsedFilter = JSON.parse(filterKey) as OpportunityFilter;
        const [feed, openItems, allItems] = await Promise.all([
          bridge.searchOpportunities(parsedFilter),
          bridge.searchOpportunities({
            status: 'open',
            preferredCountry: parsedFilter.preferredCountry,
          }),
          bridge.searchOpportunities({}),
        ]);
        if (!isCancelled()) {
          setData({ feed, openItems, allItems });
          setError(null);
        }
      } catch (err) {
        if (!isCancelled()) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!isCancelled()) {
          setLoading(false);
        }
      }
    },
    [filterKey],
  );

  const reload = useCallback(() => load(() => false), [load]);

  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  return { ...data, loading, error, reload };
}
