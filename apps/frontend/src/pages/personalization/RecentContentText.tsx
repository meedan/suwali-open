import clsx from 'clsx';
import { FormattedMessage, useIntl } from 'react-intl';

import type { Hub } from '@customTypes/hub';

import Icon from '@ui-components/layout/Icon';

import type { Cutoff } from './contentTimeline';
import personalizationStyles from './Personalization.module.css';
import { cutoffText, durationText, durationUnit, type Recency, recencyDescriptions, recencyLabels, type RecentContentState, recentContentState, windowText } from './recentContent';
import { TuningStatusLabel } from './TuningText';

export const WindowLabel = ({ days }: { days: number }) => <>{windowText(useIntl(), days)}</>;

export const Duration = ({ days }: { days: number }) => <>{durationText(useIntl(), days)}</>;

export const CutoffLabel = ({ cutoff }: { cutoff: Cutoff }) => <>{cutoffText(useIntl(), cutoff)}</>;

// A recommendation for weighting, as a heading over its reasons, naming what counts as recent
export const RecencyRecommendation = ({ recency, window }: { recency: Recency; window: number }) => {
  if (recency === 'equal') {
    return (
      <FormattedMessage
        id="recentContent.recommendEqual"
        defaultMessage="Treat all content equally"
        description="Heading over the reasons for recommending that the chatbot weigh documents the same whenever they were published"
      />
    );
  }

  const { unit, count } = durationUnit(window);
  switch (unit) {
    case 'year':
      return (
        <FormattedMessage
          id="recentContent.recommendPreferYears"
          defaultMessage="{count, plural, one {Prefer content from the last year} other {Prefer content from the last # years}}"
          description="Heading over the reasons for recommending that the chatbot use recently published documents first. Example: Prefer content from the last 2 years"
          values={{ count }}
        />
      );
    case 'month':
      return (
        <FormattedMessage
          id="recentContent.recommendPreferMonths"
          defaultMessage="{count, plural, one {Prefer content from the last month} other {Prefer content from the last # months}}"
          description="Heading over the reasons for recommending that the chatbot use recently published documents first. Example: Prefer content from the last 3 months"
          values={{ count }}
        />
      );
    case 'week':
      return (
        <FormattedMessage
          id="recentContent.recommendPreferWeeks"
          defaultMessage="{count, plural, one {Prefer content from the last week} other {Prefer content from the last # weeks}}"
          description="Heading over the reasons for recommending that the chatbot use recently published documents first. Example: Prefer content from the last 2 weeks"
          values={{ count }}
        />
      );
    default:
      return (
        <FormattedMessage
          id="recentContent.recommendPreferDays"
          defaultMessage="{count, plural, one {Prefer content from the last day} other {Prefer content from the last # days}}"
          description="Heading over the reasons for recommending that the chatbot use recently published documents first. Example: Prefer content from the last 30 days"
          values={{ count }}
        />
      );
  }
};

// What is recommended, for the status: the option, the cut-off, or a count when both parts would change
const RecommendedValue = ({ state }: { state: RecentContentState }) => {
  const cutoffRecommended = state.cutoffStatus === 'recommended' && state.recommendedCutoff !== undefined;

  if (cutoffRecommended && state.weightingStatus === 'recommended') {
    return (
      <FormattedMessage
        id="global.tuningTwoRecommendations"
        defaultMessage="2 changes"
        description="In a setting’s status, when both of its parts have a recommended change. Shown as: Recommended: 2 changes"
      />
    );
  }

  if (cutoffRecommended) return <CutoffLabel cutoff={state.recommendedCutoff!} />;

  return <FormattedMessage {...recencyLabels[state.recommended ?? state.current]} />;
};

// Where the setting stands against its recommendation, for the sidebar and the overview
export const RecentContentStatus = ({ state }: { state: RecentContentState }) => (
  <TuningStatusLabel recommendedValue={<RecommendedValue key="value" state={state} />} status={state.status} />
);

// The setting as it is, for those who can't change it
export const RecentContentDisplay = ({ hub }: { hub?: Hub | null }) => {
  const { current, windowDays, cutoff } = recentContentState(hub);

  return (
    <div className={personalizationStyles.personalizationCard}>
      <div className={clsx(personalizationStyles.listPersonalizationItem, personalizationStyles.listPersonalizationReadOnlyItem)}>
        <div className={personalizationStyles.personalizationIconWrapper}>
          <Icon aria-hidden id="countdown" />
        </div>
        <div className={personalizationStyles.listPersonalizationContentWrapper}>
          <FormattedMessage {...recencyLabels[current]} tagName="h3" />
          <FormattedMessage {...recencyDescriptions[current]} tagName="p" />
          {current === 'preferRecent' && (
            <FormattedMessage
              id="recentContent.windowValue"
              defaultMessage="<strong>Counts as recent:</strong> {window}"
              description="How far back published content counts as recent for the chatbot, as a label and its value. Example: Counts as recent: The last 30 days"
              tagName="p"
              values={{ strong: msg => <strong key="strong">{msg}</strong>, window: <WindowLabel key="window" days={windowDays} /> }}
            />
          )}
          <p><CutoffLabel cutoff={cutoff} /></p>
        </div>
      </div>
    </div>
  );
};
