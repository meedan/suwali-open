import type { ReactNode } from 'react';
import { useState } from 'react';
import { defineMessages, FormattedDate, FormattedMessage, FormattedNumber, useIntl } from 'react-intl';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchPlatformTotals, type PlatformTotals as Totals } from '@services/AdminService';

import { ToggleGroup, ToggleGroupItem } from '@ui-components/input/ToggleGroup';
import HintBox from '@ui-components/layout/HintBox';

import adminStyles from './PlatformAdmin.module.css';
import styles from './PlatformTotals.module.css';

type Period = 'all' | 'year' | 'twelve_months';

const messages = defineMessages({
  periodLabel: {
    id: 'admin.totalsPeriodLabel',
    defaultMessage: 'Period',
    description: 'Accessible label for the choice of period on the platform-admin totals section',
  },
});

type EndUserCounts = Totals['end_users'];
type Platform = keyof EndUserCounts['by_platform'];

const PLATFORM_NAMES: Record<Platform, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  sms: 'SMS',
  signal: 'Signal',
};

const PLATFORM_ORDER = Object.keys(PLATFORM_NAMES) as Platform[];

// Period starts in UTC, the same clock the API counts in
const periodStart = (period: Period): string | undefined => {
  const now = new Date();
  if (period === 'year') return new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString();
  if (period === 'twelve_months') return new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate())).toISOString();
  return undefined;
};

const strong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const number = (value: number | undefined) => (value != null ? <FormattedNumber value={value} /> : '—');

const PlatformTotals = () => {
  const intl = useIntl();
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState(() => periodStart('all'));

  const { data } = useQuery({
    queryKey: ['/admin/totals', period],
    queryFn: () => fetchPlatformTotals({ from }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });

  const onPeriodChange = (value: string) => {
    if (!value) return;
    setPeriod(value as Period);
    setFrom(periodStart(value as Period));
  };

  const endUsersCard = (label: ReactNode, counts: EndUserCounts | null | undefined) => (
    <div className={adminStyles.statCard}>
      {label}
      <dd>
        {number(counts?.total)}
        {counts && (
          <ul className={adminStyles.breakdown}>
            {PLATFORM_ORDER.map(platform => (
              <FormattedMessage
                key={platform}
                id="admin.totalsEndUsersOnPlatform"
                defaultMessage="<strong>{count}</strong> on {platform}"
                description="Number of end-users on one messaging platform, on the platform-admin totals section; {platform} is a brand name such as WhatsApp"
                values={{ platform: PLATFORM_NAMES[platform], count: <FormattedNumber key="count" value={counts.by_platform[platform] ?? 0} />, strong }}
                tagName="li"
              />
            ))}
          </ul>
        )}
      </dd>
    </div>
  );

  return (
    <section id="totals">
      <header className={styles.header}>
        <FormattedMessage
          id="admin.platformTotalsTitle"
          defaultMessage="Totals for reports"
          description="Title of the platform-admin dashboard section with totals of hubs, organizations, and end-users to quote in funder and annual reports, also used as its jump link"
          tagName="h2"
        />
        <ToggleGroup aria-label={intl.formatMessage(messages.periodLabel)} size="small" type="single" value={period} onValueChange={onPeriodChange}>
          <ToggleGroupItem value="all">
            <FormattedMessage id="admin.totalsPeriodAllTime" defaultMessage="All time" description="Choice of period on the platform-admin totals section covering everything ever counted" />
          </ToggleGroupItem>
          <ToggleGroupItem value="year">
            <FormattedMessage id="admin.totalsPeriodThisYear" defaultMessage="This year" description="Choice of period on the platform-admin totals section covering the current calendar year" />
          </ToggleGroupItem>
          <ToggleGroupItem value="twelve_months">
            <FormattedMessage id="admin.totalsPeriodLast12Months" defaultMessage="Last 12 months" description="Choice of period on the platform-admin totals section covering the past twelve months" />
          </ToggleGroupItem>
        </ToggleGroup>
      </header>
      <FormattedMessage
        id="admin.platformTotalsIntro"
        defaultMessage="Hubs, organizations, end-users, questions, and messages for the period you choose. Use these numbers in funder and annual reports."
        description="Line under the title of the platform-admin totals section saying what it counts and what it’s for"
        tagName="p"
      />
      <dl className={adminStyles.statsRow}>
        <div className={adminStyles.statCard}>
          <FormattedMessage id="admin.totalsHubsCreated" defaultMessage="Hubs created" description="Label for the number of hubs created in the chosen period on the platform-admin totals section" tagName="dt" />
          <dd>
            {number(data?.hubs.created)}
            {data && (
              <ul className={adminStyles.breakdown}>
                <FormattedMessage
                  id="admin.totalsHubsActive"
                  defaultMessage="<strong>{count}</strong> active"
                  description="How many of the hubs created in the period still exist, on the platform-admin totals section"
                  values={{ count: <FormattedNumber key="count" value={data.hubs.active} />, strong }}
                  tagName="li"
                />
                <FormattedMessage
                  id="admin.totalsHubsDeleted"
                  defaultMessage="<strong>{count}</strong> deleted"
                  description="How many of the hubs created in the period have since been deleted, on the platform-admin totals section"
                  values={{ count: <FormattedNumber key="count" value={data.hubs.deleted} />, strong }}
                  tagName="li"
                />
              </ul>
            )}
          </dd>
        </div>
        <div className={adminStyles.statCard}>
          <FormattedMessage id="admin.totalsOrganizations" defaultMessage="Organizations" description="Label for the number of organizations created in the chosen period on the platform-admin totals section" tagName="dt" />
          <dd>
            {number(data?.organizations.created)}
            {data && (
              <ul className={adminStyles.breakdown}>
                <FormattedMessage
                  id="admin.totalsOrganizationsActive"
                  defaultMessage="<strong>{count}</strong> with an active hub"
                  description="How many of the organizations created in the period still have a hub, on the platform-admin totals section"
                  values={{ count: <FormattedNumber key="count" value={data.organizations.active} />, strong }}
                  tagName="li"
                />
              </ul>
            )}
          </dd>
        </div>
        {period !== 'all' && endUsersCard(
          <FormattedMessage id="admin.totalsEndUsersReached" defaultMessage="End-users reached" description="Label for the number of end-users who messaged a chatbot in the chosen period, or ever, on the platform-admin totals section" tagName="dt" />,
          data?.end_users_reached,
        )}
        {endUsersCard(
          period === 'all'
            ? <FormattedMessage id="admin.totalsEndUsersReached" defaultMessage="End-users reached" description="Label for the number of end-users who messaged a chatbot in the chosen period, or ever, on the platform-admin totals section" tagName="dt" />
            : <FormattedMessage id="admin.totalsNewEndUsers" defaultMessage="New end-users" description="Label for the number of end-users who first messaged a chatbot in the chosen period, on the platform-admin totals section" tagName="dt" />,
          data?.end_users,
        )}
        <div className={adminStyles.statCard}>
          <FormattedMessage id="admin.totalsQuestions" defaultMessage="Questions asked" description="Label for the number of questions end-users asked a chatbot in the chosen period, on the platform-admin totals section" tagName="dt" />
          <dd>
            {number(data?.questions.total)}
            {data && (
              <ul className={adminStyles.breakdown}>
                <FormattedMessage
                  id="admin.totalsQuestionsAnswered"
                  defaultMessage="<strong>{count}</strong> answered"
                  description="How many of the questions asked in the period the chatbot answered, on the platform-admin totals section"
                  values={{ count: <FormattedNumber key="count" value={data.questions.answered} />, strong }}
                  tagName="li"
                />
                <FormattedMessage
                  id="admin.totalsQuestionsUnanswered"
                  defaultMessage="<strong>{count}</strong> not answered"
                  description="How many of the questions asked in the period the chatbot couldn’t answer, on the platform-admin totals section"
                  values={{ count: <FormattedNumber key="count" value={data.questions.unanswered} />, strong }}
                  tagName="li"
                />
              </ul>
            )}
          </dd>
        </div>
        <div className={adminStyles.statCard}>
          <FormattedMessage id="admin.totalsEndUserMessages" defaultMessage="Messages from end-users" description="Label for the number of messages end-users sent to a chatbot in the chosen period, on the platform-admin totals section" tagName="dt" />
          <dd>{number(data?.end_user_messages)}</dd>
        </div>
      </dl>
      <HintBox
        type="info"
        iconId="info"
        title={<FormattedMessage id="admin.totalsNotesTitle" defaultMessage="How these are counted" description="Title of the notes on the platform-admin totals section explaining what the numbers include" />}
        body={(
          <>
            <FormattedMessage
              id="admin.totalsFootnote"
              defaultMessage="Totals include hubs and end-users since deleted. Each hub is its own organization for now. End-users are counted once per hub, so someone who messages two hubs counts twice."
              description="Note explaining how the platform-admin totals are counted"
              tagName="span"
            />
            <FormattedMessage
              id="admin.totalsMessagesLiveOnly"
              defaultMessage="Questions and messages from end-users count hubs that still exist."
              description="Note on the platform-admin totals section explaining that the question and message counts leave out hubs since deleted"
              tagName="span"
            />
            {period !== 'all' && (
              <FormattedMessage
                id="admin.totalsReachedLiveOnly"
                defaultMessage="End-users reached in a period counts hubs that still exist."
                description="Note on the platform-admin totals section explaining that the end-users reached in a period leave out hubs since deleted"
                tagName="span"
              />
            )}
            {data?.end_users_counted_since && (
              <FormattedMessage
                id="admin.totalsCountedSince"
                defaultMessage="End-users of hubs deleted before {date} can’t be counted."
                description="Note on the platform-admin totals section; {date} is when the audit log that keeps deleted hubs’ end-users began"
                values={{ date: <FormattedDate key="date" value={data.end_users_counted_since} {...dateFormatOptions} /> }}
                tagName="span"
              />
            )}
          </>
        )}
      />
    </section>
  );
};

export default PlatformTotals;
