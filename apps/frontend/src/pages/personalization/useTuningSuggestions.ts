import { useQuery } from '@tanstack/react-query';

import { fetchTuningSuggestions } from '@services/HubService';

import { useSession } from '@root/SessionContext';

import { useCan } from '@hooks/useCapabilities';

export const tuningSuggestionsKey = (hubId?: number | string | null) => [`/hubs/${hubId}/tuning-suggestions`];

// Only the form throws on a failed load; elsewhere the suggestions are extra
export const useTuningSuggestions = ({ throwOnError = false } = {}) => {
  const hubId = useSession().currentHubId();
  const canEdit = useCan('UPDATE_HUB').allowed;

  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: tuningSuggestionsKey(hubId),
    queryFn: () => fetchTuningSuggestions(hubId!),
    enabled: Boolean(hubId) && canEdit,
    // A refetch restarts the form (see RecentContentSetting), so coming back to the tab must not discard unsaved changes
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    throwOnError,
  });

  return { suggestions: data, loading: isLoading, updatedAt: dataUpdatedAt };
};
