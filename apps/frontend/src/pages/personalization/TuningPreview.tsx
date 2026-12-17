import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useMutation } from '@tanstack/react-query';

import type { HubTuning } from '@customTypes/hub';

import { fetchTuningPreview } from '@services/HubService';

import { HttpError } from '@root/NetworkLayer';

import Button from '@ui-components/input/Button';
import TextArea from '@ui-components/input/TextArea';
import HintBox from '@ui-components/layout/HintBox';
import Icon from '@ui-components/layout/Icon';
import { PollingLoading } from '@ui-components/layout/LoadingIndicator';
import MessageBubble from '@ui-components/layout/MessageBubble';
import ParsedText from '@ui-components/layout/ParsedText';

import styles from './Personalization.module.css';

const messages = defineMessages({
  question: {
    id: 'tuningPreview.question',
    defaultMessage: 'Question',
    description: 'Label of the field where a hub admin types a question to see how the chatbot would answer it with the settings being edited',
  },
  questionPlaceholder: {
    id: 'tuningPreview.questionPlaceholder',
    defaultMessage: 'Ask a question your audience might send…',
    description: 'Placeholder of the field where a hub admin types a question to preview the chatbot’s answer',
  },
  submit: {
    id: 'tuningPreview.submit',
    defaultMessage: 'Preview answer',
    description: 'Button label to generate the chatbot’s answer to the typed question, using the settings being edited',
  },
  generateButton: {
    id: 'global.generateAnotherExample',
    defaultMessage: 'Generate another example',
    description: 'Button label to generate another preview example',
  },
});

type TuningPreviewProps = {
  hubId: number;
  // The settings as they stand in the form, saved or not
  tuning: HubTuning;
};

// Answers a typed question with the tuning being edited, before it is saved. Nothing is stored.
const TuningPreview = ({ hubId, tuning }: TuningPreviewProps) => {
  const intl = useIntl();
  const [question, setQuestion] = useState('');

  const previewMutation = useMutation({
    mutationFn: (variables: { question: string; tuning: HubTuning }) => fetchTuningPreview({ hubId, ...variables }),
  });

  const canSubmit = Boolean(question.trim()) && !previewMutation.isPending;
  const submit = () => {
    if (canSubmit) previewMutation.mutate({ question: question.trim(), tuning });
  };

  const answer = previewMutation.isSuccess ? previewMutation.data : undefined;
  const settingsChanged = answer !== undefined && JSON.stringify(previewMutation.variables?.tuning) !== JSON.stringify(tuning);
  const rateLimited = previewMutation.error instanceof HttpError && previewMutation.error.status === 429;

  return (
    <form
      className={styles.previewContainer}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <FormattedMessage
        id="tuningPreview.title"
        defaultMessage="Preview an answer"
        description="Title of the panel, beside a chatbot setting, where a hub admin asks a question to see how the chatbot would answer it"
        tagName="h2"
      />
      <FormattedMessage
        id="tuningPreview.description"
        defaultMessage="Ask any question to see how your chatbot would answer it with these settings, before you save them. It answers in the language of the question."
        description="Description of the panel where a hub admin asks a question to see how the chatbot would answer with the settings being edited"
        tagName="p"
      />
      <TextArea
        id="tuning-preview-question"
        label={intl.formatMessage(messages.question)}
        helpContent={
          <FormattedMessage
            id="global.previewPersonalizationsDisclaimer"
            defaultMessage="Your chatbot may not respond exactly the same way each time."
            description="Disclaimer about preview personalizations"
          />
        }
        placeholder={intl.formatMessage(messages.questionPlaceholder)}
        size="large"
        rows={3}
        autoGrow
        value={question}
        onChange={(e) => {
          setQuestion(e.target.value);
          // The answer belongs to the previous question
          if (!previewMutation.isIdle) previewMutation.reset();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />

      {answer === undefined && !previewMutation.isPending && (
        <Button
          className={styles.previewButton}
          disabled={!canSubmit}
          label={intl.formatMessage(messages.submit)}
          size="small"
          themeMode
          type="submit"
        />
      )}

      {previewMutation.isPending && (
        <MessageBubble size="medium" fullWidth className={styles.previewBubble}>
          <div className={styles.polling}>
            <PollingLoading size="medium" className={styles.pollingLoading} />
          </div>
        </MessageBubble>
      )}

      { answer !== undefined && (
        <div dir="auto">
          <MessageBubble size="medium" fullWidth className={styles.previewBubble}>
            <ParsedText text={answer} />
          </MessageBubble>
        </div>
      )}

      { answer !== undefined && !previewMutation.isPending && (
        <Button
          className={styles.generateButton}
          disabled={!canSubmit}
          iconLeft={<Icon id="arrow_clockwise" />}
          label={intl.formatMessage(messages.generateButton)}
          size="small"
          themeMode
          type="submit"
        />
      )}

      {answer !== undefined && settingsChanged && (
        <HintBox
          type="info"
          title={
            <FormattedMessage
              id="tuningPreview.settingsChanged"
              defaultMessage="You changed the settings after this answer. Preview it again to see the difference."
              description="Note under a previewed chatbot answer when the hub admin has changed the settings since it was generated"
            />
          }
        />
      )}

      {previewMutation.isError && (
        <div className={styles.previewMessage}>
          <p role="alert">
            {rateLimited ? (
              <FormattedMessage
                id="tuningPreview.rateLimited"
                defaultMessage="You’ve previewed many answers in a short time. Wait a few minutes and try again."
                description="Error shown when a hub admin has asked for too many answer previews in a short time"
              />
            ) : (
              <FormattedMessage
                id="tuningPreview.error"
                defaultMessage="We couldn’t generate an answer. Try again."
                description="Error shown when the chatbot’s answer to a previewed question could not be generated"
              />
            )}
          </p>
        </div>
      )}
    </form>
  );
};

export default TuningPreview;
