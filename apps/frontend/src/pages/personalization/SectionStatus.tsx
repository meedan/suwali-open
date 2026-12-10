import { FormattedMessage } from 'react-intl';

import type { Hub } from '@customTypes/hub';

import Icon from '@ui-components/layout/Icon';

import { answerLengthLabels, answerLengthState } from './answerLength';
import type { PersonalizationSection } from './personalizationSections';
import { recentContentState } from './recentContent';
import { RecentContentStatus } from './RecentContentText';
import styles from './SectionStatus.module.css';
import { TuningStatusLabel } from './TuningText';
import { usePersonalizationHub } from './usePersonalizationHub';
import { useTuningSuggestions } from './useTuningSuggestions';

type SectionStatusProps = {
  section: PersonalizationSection;
};

const Added = () => (
  <span className={styles.added}>
    <Icon aria-hidden id="check_circle_filled" />
    <FormattedMessage
      id="global.personalizationStatusAdded"
      defaultMessage="Added"
      description="Status of a personalization attribute that has been set"
    />
  </span>
);

// Where a section stands: an attribute is set or not, and resources are counted, since there can be any number
const SectionStatus = ({ section }: SectionStatusProps) => {
  const { hub, resources } = usePersonalizationHub();

  if (section.id === 'externalResource') {
    const count = (
      resources.length > 0 ?
        <FormattedMessage
          id="global.personalizationResourcesCount"
          defaultMessage="{count, plural, one {# resource} other {# resources}}"
          description="Status of the external resources personalization: how many have been added. Example: 2 resources"
          values={{ count: resources.length }}
        />
      :
        <FormattedMessage
          id="global.personalizationStatusNotSet"
          defaultMessage="Not set up yet"
          description="Status of a personalization attribute that has not been set"
        />
    );

    const hasResources = resources.length > 0;

    return (
      <span className={hasResources ? styles.added : styles.pending}>
        <Icon aria-hidden id={hasResources ? 'check_circle_filled' : 'triangle_dashed'} />
        {count}
      </span>
    );
  }

  if (section.id === 'recentContent') return <RecentContentSectionStatus hub={hub} />;

  if (section.id === 'answerLength') return <AnswerLengthSectionStatus hub={hub} />;

  if (section.isConfigured?.(hub)) return <Added />;

  return (
    <span className={styles.pending}>
      <Icon aria-hidden id="triangle_dashed" />
      <FormattedMessage
        id="global.personalizationStatusNotSet"
        defaultMessage="Not set up yet"
        description="Status of a personalization attribute that has not been set"
      />
    </span>
  );
};

// Always set up, so it says where it stands against what the hub's data recommends, when anything is
const RecentContentSectionStatus = ({ hub }: { hub?: Hub | null }) => {
  const { suggestions } = useTuningSuggestions();
  const state = recentContentState(hub, suggestions);

  return state.status === 'insufficient' ? <Added /> : <RecentContentStatus state={state} />;
};

const AnswerLengthSectionStatus = ({ hub }: { hub?: Hub | null }) => {
  const { suggestions } = useTuningSuggestions();
  const state = answerLengthState(hub, suggestions);

  if (state.status === 'insufficient' || !state.recommended) return <Added />;

  return <TuningStatusLabel recommendedValue={<FormattedMessage key="value" {...answerLengthLabels[state.recommended]} />} status={state.status} />;
};

export default SectionStatus;
