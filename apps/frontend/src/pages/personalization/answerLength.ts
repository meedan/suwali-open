import { defineMessages } from 'react-intl';

import type { AnswerLength, Hub, TuningSuggestionReason, TuningSuggestions } from '@customTypes/hub';

import { type TuningStatus, tuningStatus } from './tuning';

export const ANSWER_LENGTHS: AnswerLength[] = ['short', 'long'];

export const DEFAULT_ANSWER_LENGTH: AnswerLength = 'long';

export const answerLengthLabels = defineMessages<AnswerLength>({
  short: {
    id: 'answerLength.short',
    defaultMessage: 'Short',
    description: 'Option of the answer length setting: the chatbot answers in a sentence or two',
  },
  long: {
    id: 'answerLength.long',
    defaultMessage: 'Standard',
    description: 'Option of the answer length setting: the chatbot answers at its usual length, a few sentences or a short paragraph or two. The default option',
  },
});

export const answerLengthDescriptions = defineMessages<AnswerLength>({
  short: {
    id: 'answerLength.shortDescription',
    defaultMessage: 'A sentence or two with only the essentials.',
    description: 'Description of the short option of the answer length setting',
  },
  long: {
    id: 'answerLength.longDescription',
    defaultMessage: 'A few sentences, or a short paragraph or two for complex questions.',
    description: 'Description of the standard option of the answer length setting, the default',
  },
});

type AnswerLengthState = {
  current: AnswerLength;
  recommended?: AnswerLength;
  status: TuningStatus;
  reasons: TuningSuggestionReason[];
};

export const answerLengthState = (hub?: Hub | null, suggestions?: TuningSuggestions): AnswerLengthState => {
  const tuning = hub?.tuning ?? {};
  const current = tuning.answer_length ?? DEFAULT_ANSWER_LENGTH;
  const recommended = suggestions?.answer_length.value ?? undefined;
  const status = tuningStatus({ hasRecommendation: Boolean(recommended), matches: current === recommended, saved: 'answer_length' in tuning });

  return { current, recommended, status, reasons: suggestions?.answer_length.reasons ?? [] };
};
