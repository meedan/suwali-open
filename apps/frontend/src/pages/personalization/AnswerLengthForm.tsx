import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { AnswerLength, Hub, TuningSuggestions } from '@customTypes/hub';

import { updateHubTuning } from '@services/HubService';

import RadioCard from '@ui-components/layout/RadioCard';

import { ANSWER_LENGTHS, answerLengthDescriptions, answerLengthLabels, answerLengthState, DEFAULT_ANSWER_LENGTH } from './answerLength';
import styles from './Personalization.module.css';
import PersonalizationFormFooter from './PersonalizationFormFooter';
import { personalizationFormMessages } from './personalizationFormMessages';
import { personalizationMessages } from './personalizationSections';
import TuningPreview from './TuningPreview';
import TuningSuggestionReasons from './TuningSuggestionReasons';
import { PartStatus, RecommendedBadge } from './TuningText';

const messages = defineMessages({
  keepCurrent: {
    id: 'global.tuningKeepCurrent',
    defaultMessage: 'Keep current setting',
    description: 'Button label to keep a setting as it is instead of the option the hub’s data recommends',
  },
});

type AnswerLengthFormProps = {
  hub: Hub;
  suggestions?: TuningSuggestions;
  onSuccess: () => void;
  onError: () => void;
};

const AnswerLengthForm = ({ hub, suggestions, onSuccess, onError }: AnswerLengthFormProps) => {
  const intl = useIntl();
  const { current, recommended, status, reasons } = answerLengthState(hub, suggestions);
  const open = status === 'recommended';
  const [selected, setSelected] = useState<AnswerLength>(open && recommended ? recommended : current);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const save = async (answerLength: AnswerLength) => {
    setIsSubmitting(true);
    try {
      await updateHubTuning(hub.id, { answer_length: answerLength });
      onSuccess();
    } catch {
      onError();
    } finally {
      setIsSubmitting(false);
    }
  };

  const keepCurrent = () => {
    setSelected(current);
    save(current);
  };

  return (
    <>
      <div className={styles.personalizationFormWrapper}>
        <fieldset aria-label={intl.formatMessage(personalizationMessages.answerLength)} className={styles.fieldGroup}>
          <div className={styles.optionCards}>
            {ANSWER_LENGTHS.map(length => (
              <RadioCard
                key={length}
                name="answer-length"
                size="large"
                title={
                  <>
                    <FormattedMessage {...answerLengthLabels[length]} />
                    {length === DEFAULT_ANSWER_LENGTH && (
                      <span className={styles.defaultBadge}>
                        <FormattedMessage
                          id="global.default"
                          defaultMessage="Default"
                          description="Label or title for a default status of an item or selection"
                        />
                      </span>
                    )}
                    {length === recommended && <RecommendedBadge matches={status === 'matches'} />}
                  </>
                }
                description={<FormattedMessage {...answerLengthDescriptions[length]} />}
                value={length}
                selected={selected === length}
                onChange={() => setSelected(length)}
              />
            ))}
          </div>
        </fieldset>

        {recommended && (
          <TuningSuggestionReasons
            status={status}
            parts={[{
              key: 'length',
              label: <FormattedMessage {...answerLengthLabels[recommended]} />,
              status: <PartStatus status={status} />,
              reasons,
            }]}
            onUseRecommended={selected === recommended ? undefined : () => setSelected(recommended)}
          />
        )}

        <PersonalizationFormFooter
          // Saving while a recommendation is open records the choice, even when it is the current length
          canSave={open || selected !== current}
          isSubmitting={isSubmitting}
          saveLabel={intl.formatMessage(personalizationFormMessages.answerLengthSave)}
          secondaryAction={open ? { label: intl.formatMessage(messages.keepCurrent) } : 'discard'}
          showSecondary={open || selected !== current}
          onSave={() => save(selected)}
          onSecondary={open ? keepCurrent : () => setSelected(current)}
        />
      </div>
      <TuningPreview hubId={hub.id} tuning={{ answer_length: selected }} />
    </>
  );
};

export default AnswerLengthForm;
