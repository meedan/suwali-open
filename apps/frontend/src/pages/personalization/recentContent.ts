import { defineMessages, type IntlShape } from 'react-intl';

import type { Hub, TuningSuggestionReason, TuningSuggestions } from '@customTypes/hub';

import type { Cutoff } from './contentTimeline';
import { overallStatus, type TuningStatus, tuningStatus } from './tuning';

export type Recency = 'equal' | 'preferRecent';

// The Knowledge Service's window when the hub has none saved
export const DEFAULT_WINDOW_DAYS = 30;

export type RecentContentState = {
  current: Recency;
  recommended?: Recency;
  windowDays: number;
  recommendedWindow?: number;
  cutoff: Cutoff;
  // Missing when nothing old enough to ignore stands out
  recommendedCutoff?: number;
  // How dates weigh in, with what counts as recent; and the oldest content used at all
  weightingStatus: TuningStatus;
  cutoffStatus: TuningStatus;
  // Where the setting stands across both, for the sidebar and the overview
  status: TuningStatus;
  weightingReasons: TuningSuggestionReason[];
  cutoffReasons: TuningSuggestionReason[];
};

const toRecency = (preferRecent?: boolean): Recency => (preferRecent ? 'preferRecent' : 'equal');

export const recentContentState = (hub?: Hub | null, suggestions?: TuningSuggestions): RecentContentState => {
  const tuning = hub?.tuning ?? {};
  const current = toRecency(tuning.recency_first);
  // Without enough citations the API falls back on the document count, which says nothing about the hub: no recommendation
  const provisional = Boolean(suggestions?.recency_first.reasons.some(({ code }) => code === 'not_enough_citations'));
  const recommended = suggestions && !provisional ? toRecency(suggestions.recency_first.value) : undefined;
  const windowDays = tuning.recency_window_days ?? DEFAULT_WINDOW_DAYS;
  const recommendedWindow = suggestions?.recency_window_days.value ?? undefined;
  const cutoff = tuning.max_content_age_days ?? null;
  const recommendedCutoff = suggestions?.max_content_age_days.value ?? undefined;

  const weightingMatches = current === recommended
    && (recommended === 'equal' || recommendedWindow === undefined || windowDays === recommendedWindow);
  const weightingStatus = provisional
    ? 'waiting'
    : tuningStatus({ hasRecommendation: Boolean(recommended), matches: weightingMatches, saved: typeof tuning.recency_first === 'boolean' });
  const cutoffStatus = tuningStatus({ hasRecommendation: recommendedCutoff !== undefined, matches: cutoff === recommendedCutoff, saved: 'max_content_age_days' in tuning });

  // The window's reasons repeat the citation one, and add any about undated documents
  const weightingReasons = (suggestions?.recency_first.reasons ?? [])
    .filter(({ code }) => code !== 'documents_over_threshold' && code !== 'documents_under_threshold');
  const windowExtras = (suggestions?.recency_window_days.reasons ?? []).filter(({ code }) => !weightingReasons.some(reason => reason.code === code));

  return {
    current,
    recommended,
    windowDays,
    recommendedWindow,
    cutoff,
    recommendedCutoff,
    weightingStatus,
    cutoffStatus,
    status: overallStatus([weightingStatus, cutoffStatus]),
    weightingReasons: [...weightingReasons, ...windowExtras],
    cutoffReasons: suggestions?.max_content_age_days.reasons ?? [],
  };
};

// A duration in the largest whole unit it fills, so 14 days reads as 2 weeks and 365 as 1 year
export const durationUnit = (days: number): { unit: 'day' | 'week' | 'month' | 'year'; count: number } => {
  if (days % 365 === 0) return { unit: 'year', count: days / 365 };
  if (days > 30 && days % 30 === 0) return { unit: 'month', count: days / 30 };
  if (days % 7 === 0) return { unit: 'week', count: days / 7 };
  return { unit: 'day', count: days };
};

export const recencyLabels = defineMessages<Recency>({
  equal: {
    id: 'recentContent.equal',
    defaultMessage: 'All content equally',
    description: 'How the chatbot weighs content by its publication date, when old and new count the same. Shown as a heading, in a summary of the setting, and as the value of a slider',
  },
  preferRecent: {
    id: 'recentContent.preferRecent',
    defaultMessage: 'Prefer recent content',
    description: 'How the chatbot weighs content by its publication date, when newer content is used first. Shown as a heading and in a summary of the setting',
  },
});

export const recencyDescriptions = defineMessages<Recency>({
  equal: {
    id: 'recentContent.equalDescription',
    defaultMessage: 'Old and new documents count the same. Best for guides and reference material that stay accurate.',
    description: 'Explains the option where the chatbot weighs old and new content the same',
  },
  preferRecent: {
    id: 'recentContent.preferRecentDescription',
    defaultMessage: 'Your chatbot searches recent documents first. Older ones still answer questions nothing recent covers.',
    description: 'Explains the option where the chatbot searches recently published content first',
  },
});

const windowMessages = defineMessages({
  year: {
    id: 'global.theLastYears',
    defaultMessage: '{count, plural, one {The last year} other {The last # years}}',
    description: 'Reusable: a period reaching back from today. Example: The last 2 years',
  },
  month: {
    id: 'global.theLastMonths',
    defaultMessage: '{count, plural, one {The last month} other {The last # months}}',
    description: 'Reusable: a period reaching back from today. Example: The last 3 months',
  },
  week: {
    id: 'global.theLastWeeks',
    defaultMessage: '{count, plural, one {The last week} other {The last # weeks}}',
    description: 'Reusable: a period reaching back from today. Example: The last 2 weeks',
  },
  day: {
    id: 'global.theLastDays',
    defaultMessage: '{count, plural, one {The last day} other {The last # days}}',
    description: 'Reusable: a period reaching back from today. Example: The last 30 days',
  },
});

const cutoffMessages = defineMessages({
  none: {
    id: 'recentContent.cutoffNone',
    defaultMessage: 'Use all content, however old',
    description: 'The oldest content the chatbot uses, when there is no limit. Shown in a summary of the setting and as the value of a slider',
  },
  olderThan: {
    id: 'recentContent.cutoffOlderThan',
    defaultMessage: 'Ignore content older than {age}',
    description: 'The oldest content the chatbot uses: documents published longer ago are ignored. Shown as a heading, in a summary of the setting, and as the value of a slider. {age} is a duration. Example: Ignore content older than 2 years',
  },
});

// How far back a range reaches from today, such as The last 3 months
export const windowText = (intl: IntlShape, days: number) => {
  const { unit, count } = durationUnit(days);
  return intl.formatMessage(windowMessages[unit], { count });
};

// A duration in the reader's language, such as 2 years or 30 days
export const durationText = (intl: IntlShape, days: number, unitDisplay: 'long' | 'narrow' = 'long') => {
  const { unit, count } = durationUnit(days);
  return intl.formatNumber(count, { style: 'unit', unit, unitDisplay });
};

export const cutoffText = (intl: IntlShape, cutoff: Cutoff) => (cutoff === null
  ? intl.formatMessage(cutoffMessages.none)
  : intl.formatMessage(cutoffMessages.olderThan, { age: durationText(intl, cutoff) }));

export const timelineMessages = defineMessages({
  cutoffLabel: {
    id: 'recentContent.cutoffLabel',
    defaultMessage: 'Oldest content to use',
    description: 'Label of the choice of how old content can be for the chatbot to use it',
  },
  optionRecommended: {
    id: 'global.optionRecommended',
    defaultMessage: '{option} (recommended)',
    description: 'An option in a list that the hub’s own data recommends. Example: Ignore content older than 2 years (recommended)',
  },
  windowLabel: {
    id: 'recentContent.windowLabel',
    defaultMessage: 'What counts as recent',
    description: 'Label of the choice of how far back published content counts as recent for the chatbot',
  },
  allContent: {
    id: 'recentContent.allContent',
    defaultMessage: 'All content',
    description: 'Value beside the label of the box of content the chatbot can use, when it can use everything however old',
  },
  presetLabel: {
    id: 'recentContent.presetsLabel',
    defaultMessage: 'Start from',
    description: 'Label of a choice below a timeline slider that moves both handles to the current settings or the recommended ones',
  },
});
