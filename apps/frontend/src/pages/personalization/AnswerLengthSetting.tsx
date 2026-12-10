import type { Hub } from '@customTypes/hub';

import { PanelLoading } from '@ui-components/layout/LoadingIndicator';

import AnswerLengthForm from './AnswerLengthForm';
import { useTuningSuggestions } from './useTuningSuggestions';

type AnswerLengthSettingProps = {
  hub: Hub;
  onSuccess: () => void;
  onError: () => void;
};

// The form waits for the suggestions, since it starts on what they recommend
const AnswerLengthSetting = ({ hub, onSuccess, onError }: AnswerLengthSettingProps) => {
  const { suggestions, loading } = useTuningSuggestions({ throwOnError: true });

  if (loading) return <PanelLoading />;

  return <AnswerLengthForm key={hub.tuning?.answer_length} hub={hub} suggestions={suggestions} onError={onError} onSuccess={onSuccess} />;
};

export default AnswerLengthSetting;
