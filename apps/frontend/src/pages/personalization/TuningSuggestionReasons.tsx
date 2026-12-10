import { FormattedDate, FormattedMessage, FormattedNumber } from 'react-intl';

import type { TuningSuggestionReason, TuningSuggestions } from '@customTypes/hub';

import Button from '@ui-components/input/Button';
import HintBox from '@ui-components/layout/HintBox';
import Icon from '@ui-components/layout/Icon';

import { Duration } from './RecentContentText';
import type { TuningStatus } from './tuning';
import styles from './TuningSuggestionReasons.module.css';

const Percent = ({ value }: { value: number }) => <FormattedNumber maximumFractionDigits={0} style="percent" value={value / 100} />;

// The number stays in the message, so translators place it and agree with it; <marker> renders it as the badge
const marker = (chunks: React.ReactNode[]) => <span key="marker" className={styles.marker}>{chunks}</span>;

const IconMarker = ({ id = 'countdown_pie' }: { id?: string }) => (
  <span className={styles.marker}>
    <Icon aria-hidden id={id} />
  </span>
);

const reasonContent = ({ code, data }: TuningSuggestionReason): React.ReactNode => {
  switch (code) {
    case 'documents_over_threshold':
      return (
        <FormattedMessage
          id="recentContent.reasonDocumentsOverThreshold"
          defaultMessage="{count, plural, one {<marker>#</marker> document in your hub. With more than {threshold, number}, recent documents can get lost among older ones.} other {<marker>#</marker> documents in your hub. With more than {threshold, number}, recent documents can get lost among older ones.}}"
          description="The number of documents in the hub, given as the reason to recommend that the chatbot search recent documents first. {threshold} is the number of documents above which it is recommended. The number inside <marker> is shown large, in a badge before the text; keep the tag around it"
          values={{ count: data.documents_count, threshold: data.threshold, marker }}
        />
      );
    case 'documents_under_threshold':
      return (
        <FormattedMessage
          id="recentContent.reasonDocumentsUnderThreshold"
          defaultMessage="{count, plural, one {<marker>#</marker> document in your hub. We recommend preferring recent content once you have more than {threshold, number}.} other {<marker>#</marker> documents in your hub. We recommend preferring recent content once you have more than {threshold, number}.}}"
          description="The number of documents in the hub, given as the reason the chatbot weighs all content equally for now. {threshold} is the number of documents above which preferring recent content is recommended. The number inside <marker> is shown large, in a badge before the text; keep the tag around it"
          values={{ count: data.documents_count, threshold: data.threshold, marker }}
        />
      );
    case 'not_enough_citations':
      return (
        <FormattedMessage
          id="recentContent.reasonNotEnoughCitations"
          defaultMessage="{count, plural, one {<marker>#</marker> document cited in answers recently. Once there are {minimum, number}, we also look at how old they are.} other {<marker>#</marker> documents cited in answers recently. Once there are {minimum, number}, we also look at how old they are.}}"
          description="How many documents the chatbot’s recent answers cited, given as the reason a recommendation rests on less data. {minimum} is how many citations are needed. The number inside <marker> is shown large, in a badge before the text; keep the tag around it"
          values={{ count: data.citations_count, minimum: data.minimum, marker }}
        />
      );
    case 'cited_documents_within_window':
      return (
        <FormattedMessage
          id="recentContent.reasonCitedWithinWindow"
          defaultMessage="<marker>{percent}</marker> of the documents cited in recent answers were published less than {age} ago."
          description="A percentage given as a reason for a recommendation: the share of documents cited in the chatbot’s recent answers that are newer than a duration. {age} is a duration, such as 3 months. The percentage inside <marker> is shown large, in a badge before the text; keep the tag around it. Example: 85% of the documents cited in recent answers were published less than 3 months ago."
          values={{ percent: <Percent key="percent" value={data.percent} />, age: <Duration key="age" days={data.window_days} />, marker }}
        />
      );
    case 'content_newer_than_windows':
      return (
        <>
          <IconMarker />
          {data.oldest_published_on ? (
            <FormattedMessage
              id="recentContent.reasonContentNewerThanWindows"
              defaultMessage="Your oldest document was published on {date}, so there isn’t older content to prefer recent content over."
              description="A reason for recommending that the chatbot weigh all content equally: all the hub’s dated documents are recent. Example: … published on Oct 2, 2026, …"
              values={{ date: <FormattedDate key="date" day="numeric" month="short" timeZone="UTC" value={data.oldest_published_on} year="numeric" /> }}
            />
          ) : (
            <FormattedMessage
              id="recentContent.reasonNoDatedDocuments"
              defaultMessage="None of your documents has a publication date, so there isn’t older content to prefer recent content over."
              description="A reason for recommending that the chatbot weigh all content equally: no document in the hub has a publication date"
            />
          )}
        </>
      );
    case 'documents_without_date':
      return (
        <FormattedMessage
          id="recentContent.reasonDocumentsWithoutDate"
          defaultMessage="<marker>{percent}</marker> of your documents have no publication date. Your chatbot never treats them as recent, and never ignores them as too old."
          description="A percentage given as a reason for a recommendation: the share of the hub’s documents with no publication date. The percentage inside <marker> is shown large, in a badge before the text; keep the tag around it"
          values={{ percent: <Percent key="percent" value={data.percent} />, marker }}
        />
      );
    case 'no_dated_citations':
      return (
        <>
          <IconMarker />
          <FormattedMessage
            id="recentContent.reasonNoDatedCitations"
            defaultMessage="None of the documents cited in recent answers has a publication date."
            description="A reason no oldest age for content is recommended: the documents the chatbot’s recent answers cite have no publication date"
          />
        </>
      );
    case 'window_longer_than_ages':
      return (
        <>
          <IconMarker />
          <FormattedMessage
            id="recentContent.reasonWindowLongerThanAges"
            defaultMessage="What counts as recent, {age}, is longer than any age we would recommend ignoring content beyond."
            description="A reason no oldest age for content is recommended: the hub’s window for recent content is already long. {age} is a duration, such as 5 years"
            values={{ age: <Duration key="age" days={data.window_days} /> }}
          />
        </>
      );
    case 'cited_documents_within_age':
      return (
        <FormattedMessage
          id="recentContent.reasonCitedWithinAge"
          defaultMessage="<marker>{percent}</marker> of the dated documents cited in recent answers were published less than {age} ago."
          description="A percentage given as a reason for a recommendation: the share of dated documents cited in the chatbot’s recent answers that are newer than a duration. {age} is a duration, such as 2 years. The percentage inside <marker> is shown large, in a badge before the text; keep the tag around it"
          values={{ percent: <Percent key="percent" value={data.percent} />, age: <Duration key="age" days={data.max_age_days} />, marker }}
        />
      );
    case 'documents_older_than_age':
      return (
        <FormattedMessage
          id="recentContent.reasonDocumentsOlderThanAge"
          defaultMessage="{count, plural, one {<marker>#</marker> document published more than {age} ago, {percent} of your documents.} other {<marker>#</marker> documents published more than {age} ago, {percent} of your documents.}}"
          description="A number given as a reason for a recommendation: how many of the hub’s documents are older than a duration, and their share of all its documents. {age} is a duration, such as 2 years. The number inside <marker> is shown large, in a badge before the text; keep the tag around it. Example: 120 documents published more than 2 years ago, 40% of your documents."
          values={{ count: data.count, age: <Duration key="age" days={data.max_age_days} />, percent: <Percent key="percent" value={data.percent} />, marker }}
        />
      );
    case 'documents_imported_together':
      return (
        <FormattedMessage
          id="recentContent.reasonDocumentsImportedTogether"
          defaultMessage="{count, plural, one {<marker>#</marker> of the old documents came from {source}, added on {date}, though published long before.} other {<marker>#</marker> of the old documents came from {source}, all added on {date}, though published long before.}}"
          description="A number given as a reason for a recommendation: how many old documents one data source added in a single day. {source} is the data source’s name. The number inside <marker> is shown large, in a badge before the text; keep the tag around it. Example: 80 of the old documents came from Old website, all added on Sep 3, 2025, though published long before."
          values={{
            count: data.documents_count,
            source: data.source_name,
            date: <FormattedDate key="date" day="numeric" month="short" timeZone="UTC" value={data.imported_on} year="numeric" />,
            marker,
          }}
        />
      );
    case 'sms_connected':
      return (
        <>
          <IconMarker id="sms" />
          <FormattedMessage
            id="answerLength.reasonSmsConnected"
            defaultMessage="SMS is connected. Longer answers are split into several text messages, and each one costs money to send."
            description="The reason to recommend short answers from the chatbot: the hub sends answers by SMS, where longer answers take several paid messages"
          />
        </>
      );
    // Comes with no suggested length, so there is no recommendation to explain
    case 'sms_not_connected':
      return null;
  }
};

const ReasonList = ({ reasons }: { reasons: TuningSuggestionReason[] }) => (
  <ul className={styles.reasons}>
    {reasons.map(reason => <li key={reason.code}>{reasonContent(reason)}</li>)}
  </ul>
);

// One recommended part of the setting, under its own name and status
export type ReasonPart = { key: string; label: React.ReactNode; status: React.ReactNode; description?: React.ReactNode; reasons: TuningSuggestionReason[] };

type TuningSuggestionReasonsProps = {
  parts: ReasonPart[];
  // Where the setting stands overall: success once it matches, warning while waiting for data, info otherwise
  status: TuningStatus;
  // How much data the recommendation rests on, and the rules it was worked out with
  basis?: Pick<TuningSuggestions, 'answers_count' | 'period_days' | 'thresholds' | 'checked_at'>;
  // Selects the recommendation without saving it; missing hides the button
  onUseRecommended?: () => void;
};

// The case for each recommended part, from the hub's own data
const boxType = { matches: 'success', waiting: 'warning' } as const;

const BoxTitle = ({ status }: { status: TuningStatus }) => {
  switch (status) {
    case 'matches':
      return (
        <FormattedMessage
          id="global.tuningHeadingMatches"
          defaultMessage="Your settings match your data"
          description="Heading of the box explaining a setting’s recommendations, once the setting uses what is recommended"
        />
      );
    case 'waiting':
      return (
        <FormattedMessage
          id="global.tuningHeadingWaiting"
          defaultMessage="Not enough data yet"
          description="Heading of the box explaining a setting’s recommendations, while the hub has too little data to confirm or change the setting"
        />
      );
    default:
      return (
        <FormattedMessage
          id="global.tuningHeadingRecommended"
          defaultMessage="Recommended for your chatbot"
          description="Heading of the box explaining why the hub’s data recommends an option of a setting"
        />
      );
  }
};

const percent = (value: number) => value / 100;

// How much data the recommendations rest on, opening the rules behind them and when they were worked out
const HowWeDecide = ({ basis }: { basis: NonNullable<TuningSuggestionReasonsProps['basis']> }) => {
  const { thresholds } = basis;
  return (
    <details className={styles.howWeDecide}>
      <FormattedMessage
        id="global.tuningBasedOnAnswers"
        defaultMessage="{answerCount, plural, one {{days, plural, one {Based on {answerCount, number} answer over the last # day} other {Based on {answerCount, number} answer over the last # days}}} other {{days, plural, one {Based on {answerCount, number} answers over the last # day} other {Based on {answerCount, number} answers over the last # days}}}}"
        description="Toggle under the reasons for a recommendation: how many of the chatbot’s answers they come from; opens how the recommendation is made. Example: Based on 1,284 answers over the last 30 days"
        tagName="summary"
        values={{ answerCount: basis.answers_count, days: basis.period_days }}
      />
      <p>
        <FormattedMessage
          id="recentContent.ruleCitationsBasis"
          defaultMessage="{days, plural, one {We look at the documents your chatbot cited in its answers to end-users over the last # day.} other {We look at the documents your chatbot cited in its answers to end-users over the last # days.}}"
          description="Inside how the recent content recommendation is made: first sentence of a paragraph, saying which documents the rules that follow look at"
          values={{ days: basis.period_days }}
        />
        {' '}
        <FormattedMessage
          id="recentContent.ruleRecentPeriod"
          defaultMessage="For what counts as recent, we recommend the shortest period within which at least {windowShare} of the documents cited were published. Documents without a publication date never count as recent."
          description="Inside how the recent content recommendation is made: sentences in a paragraph, the rule that picks what counts as recent. {windowShare} is a percentage, such as 80%"
          values={{ windowShare: <FormattedNumber key="windowShare" style="percent" value={percent(thresholds.window_coverage_percent)} /> }}
        />
        {' '}
        <FormattedMessage
          id="recentContent.ruleMaxAge"
          defaultMessage="To ignore older content, we recommend the shortest age within which at least {ageShare} of the dated documents cited were published, if content older than that makes up at least {ignoredShare} of your documents."
          description="Inside how the recent content recommendation is made: last sentence of a paragraph, the rule that picks the age beyond which content is ignored. {ageShare} and {ignoredShare} are percentages, such as 80%"
          values={{
            ageShare: <FormattedNumber key="ageShare" style="percent" value={percent(thresholds.max_age_coverage_percent)} />,
            ignoredShare: <FormattedNumber key="ignoredShare" style="percent" value={percent(thresholds.max_age_minimum_ignored_percent)} />,
          }}
        />
      </p>
      <FormattedMessage
        id="recentContent.ruleNotEnoughCitations"
        defaultMessage="{minimum, plural, one {{documents, plural, one {Until answers cite at least {minimum, number} document, we recommend preferring recent content once you have more than # document, and don’t recommend a period or an age.} other {Until answers cite at least {minimum, number} document, we recommend preferring recent content once you have more than # documents, and don’t recommend a period or an age.}}} other {{documents, plural, one {Until answers cite at least {minimum, number} documents, we recommend preferring recent content once you have more than # document, and don’t recommend a period or an age.} other {Until answers cite at least {minimum, number} documents, we recommend preferring recent content once you have more than # documents, and don’t recommend a period or an age.}}}}"
        description="Inside how the recent content recommendation is made: what is recommended while the hub has too few answers"
        tagName="p"
        values={{ minimum: thresholds.minimum_citations, documents: thresholds.recency_first_documents }}
      />
      <FormattedMessage
        id="global.tuningLastChecked"
        defaultMessage="Last checked {date}. We check again each time you open this page."
        description="Inside how a tuning recommendation is made: when the hub’s data was last checked. Example: Last checked Dec 9, 2026, 3:22 PM. …"
        tagName="p"
        values={{
          date: <FormattedDate key="date" day="numeric" hour="numeric" minute="2-digit" month="short" value={basis.checked_at} year="numeric" />,
        }}
      />
    </details>
  );
};

const TuningSuggestionReasons = ({ parts, status, basis, onUseRecommended }: TuningSuggestionReasonsProps) => (
  <HintBox
    actions={onUseRecommended && (
      <Button
        label={parts.length > 1 ? (
          <FormattedMessage
            id="global.tuningUseRecommendedSettings"
            defaultMessage="Use recommended settings"
            description="Button that selects the settings the hub’s data recommends for a setting with several parts, without saving them"
          />
        ) : (
          <FormattedMessage
            id="global.tuningUseRecommended"
            defaultMessage="Use recommended option"
            description="Button that selects the option the hub’s data recommends for a setting, without saving it"
          />
        )}
        size="small"
        themeMode
        variant="filled"
        onClick={onUseRecommended}
      />
    )}
    body={
      <>
        {parts.map(part => (
          <section key={part.key} className={styles.part}>
            <h4>
              {part.label}
              {part.status}
            </h4>
            {part.description && <p>{part.description}</p>}
            {part.reasons.length > 0 && <ReasonList reasons={part.reasons} />}
          </section>
        ))}
        {basis && <HowWeDecide basis={basis} />}
      </>
    }
    size="large"
    title={<BoxTitle status={status} />}
    type={status === 'matches' || status === 'waiting' ? boxType[status] : 'info'}
  />
);

export default TuningSuggestionReasons;
