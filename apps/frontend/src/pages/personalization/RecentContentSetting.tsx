import { useQueryClient } from '@tanstack/react-query';

import type { Hub } from '@customTypes/hub';

import { PanelLoading } from '@ui-components/layout/LoadingIndicator';

import RecentContentForm from './RecentContentForm';
import { tuningSuggestionsKey, useTuningSuggestions } from './useTuningSuggestions';

type RecentContentSettingProps = {
  hub: Hub;
  onSuccess: () => void;
  onError: () => void;
};

// The form waits for the suggestions, since it starts on what they recommend
const RecentContentSetting = ({ hub, onSuccess, onError }: RecentContentSettingProps) => {
  const queryClient = useQueryClient();
  const { suggestions, loading, updatedAt } = useTuningSuggestions({ throwOnError: true });

  if (loading) return <PanelLoading />;

  return (
    <RecentContentForm
      // Starts again from what was saved and what is now recommended, as a saved window changes the suggested cut-off
      key={`${JSON.stringify(hub.tuning ?? {})}-${updatedAt}`}
      hub={hub}
      suggestions={suggestions}
      onError={onError}
      onSuccess={() => {
        queryClient.invalidateQueries({ queryKey: tuningSuggestionsKey(hub.id) });
        onSuccess();
      }}
    />
  );
};

export default RecentContentSetting;
