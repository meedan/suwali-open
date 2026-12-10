import type { ReactNode } from 'react';
import { useState } from 'react';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';
import { useQueries } from '@tanstack/react-query';

import { dateFormatOptions, getTrialStatus } from '@helpers/platform-admin';

import {
  type AdminHub,
  type AttentionUser,
  fetchAdminHubs,
  fetchAdminMessageReportsByHub,
  fetchInactiveUsers,
  fetchUnconfirmedUsers,
  fetchUsersPendingApproval,
  fetchUsersWithNoHub,
} from '@services/AdminService';

import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import AttentionSignal, { type AttentionSignalItem, type AttentionSignalProps } from './AttentionSignal';
import styles from './NeedsAttention.module.css';

const RECENT_DAYS = 7;

const hubLink = (hub: { id: number; name: string }) => (
  <Link key="hub" to={`/platform-admin/hubs/${hub.id}`}>{hub.name}</Link>
);

const personItems = (users: AttentionUser[] | undefined): AttentionSignalItem[] =>
  (users ?? []).map(user => ({
    key: `${user.id}-${user.hub_id ?? 'none'}`,
    content: (
      <>
        <Link to={`/platform-admin/users/${user.id}`}>{user.email}</Link>
        {user.hub_name && <span className={styles.itemDetail}>{user.hub_name}</span>}
      </>
    ),
  }));

// Hubs on their way out need no follow-up on anything else
const isBeingDeleted = (hub: AdminHub) => !!hub.deletion_requested_at || !!hub.trial_deletion_due_at;

const byDate = (date: (hub: AdminHub) => string | null) => (a: AdminHub, b: AdminHub) =>
  (date(a) ?? '').localeCompare(date(b) ?? '');

// failed: its data didn't load, so a count of zero would wrongly read as all clear
type Signal = AttentionSignalProps & { key: string; failed: boolean };

type SignalSectionProps = {
  id: string;
  title: ReactNode;
  signals: Signal[];
  loading: boolean;
};

const SignalSection = ({ id, title, signals, loading }: SignalSectionProps) => (
  <section id={id} className={styles.needsAttention}>
    <h2>{title}</h2>
    {signals.some(signal => signal.failed) && (
      <FormattedMessage id="admin.needsAttentionLoadFailed" defaultMessage="We couldn’t load some of these checks." description="Shown on the platform-admin dashboard when some of the needs-attention data fails to load" tagName="p" />
    )}
    {loading ? <TableSkeleton rows={3} /> : (
      <ul className={styles.signals}>
        {signals.filter(signal => !signal.failed).map(({ key, severity, label, items, link }) => (
          <AttentionSignal key={key} severity={severity} label={label} items={items} link={link} />
        ))}
      </ul>
    )}
  </section>
);

const attentionPageLink = (section: string) => ({
  to: `/platform-admin/attention#${section}`,
  label: <FormattedMessage id="global.usersNeedingAttention" defaultMessage="Users needing attention" description="Reusable name of the platform-admin page listing people who may need help from support, used as its title and in links to it" />,
});

const NeedsAttention = () => {
  const [since] = useState(() => new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000).toISOString());

  const [hubsQuery, pendingQuery, unconfirmedQuery, noHubQuery, inactiveQuery, reportsQuery] = useQueries({
    queries: [
      { queryKey: ['/admin/hubs'], queryFn: fetchAdminHubs, staleTime: 5 * 60 * 1000 },
      { queryKey: ['/admin/users/pending-approval'], queryFn: fetchUsersPendingApproval },
      { queryKey: ['/admin/users/unconfirmed'], queryFn: fetchUnconfirmedUsers },
      { queryKey: ['/admin/users/no-hub'], queryFn: fetchUsersWithNoHub },
      { queryKey: ['/admin/users/inactive'], queryFn: fetchInactiveUsers },
      { queryKey: ['/admin/message-reports/by-hub', since], queryFn: () => fetchAdminMessageReportsByHub({ since }) },
    ],
  });

  const hubs = hubsQuery.data ?? [];
  const trialsEnding = hubs
    .filter(hub => !hub.trial_expired && getTrialStatus(false, hub.trial_ends_at) === 'pink')
    .sort(byDate(hub => hub.trial_ends_at));
  const expiredTrials = hubs
    .filter(hub => hub.trial_deletion_due_at && !hub.deletion_requested_at)
    .sort(byDate(hub => hub.trial_deletion_due_at));
  const deletionScheduled = hubs.filter(hub => hub.deletion_requested_at).sort(byDate(hub => hub.deletion_requested_at));
  const documentErrors = hubs
    .filter(hub => hub.document_errors_count > 0 && !isBeingDeleted(hub))
    .sort((a, b) => b.document_errors_count - a.document_errors_count);
  const noSources = hubs.filter(hub => hub.sources_count === 0 && !isBeingDeleted(hub));

  const reportsByHub = reportsQuery.data ?? [];

  const hubSignals: Signal[] = [
    {
      key: 'trials-ending',
      failed: hubsQuery.isError,
      severity: 'pink',
      label: <FormattedMessage id="admin.attentionTrialsEnding" defaultMessage="Trials ending within 7 days ({count})" description="Heading on the platform-admin dashboard for hubs whose free trial ends within a week, with the number of hubs" values={{ count: trialsEnding.length }} />,
      items: trialsEnding.map(hub => ({
        key: hub.id,
        content: <FormattedMessage id="admin.attentionTrialEndsOn" defaultMessage="{hub}, ends {date}" description="A hub on the platform-admin dashboard whose trial ends soon; {hub} is its name and {date} the day the trial ends" values={{ hub: hubLink(hub), date: <FormattedDate key="date" value={hub.trial_ends_at!} {...dateFormatOptions} /> }} />,
      })),
    },
    {
      key: 'expired-trials',
      failed: hubsQuery.isError,
      severity: 'pink',
      label: <FormattedMessage id="admin.attentionExpiredTrials" defaultMessage="Expired trials awaiting deletion ({count})" description="Heading on the platform-admin dashboard for hubs whose free trial has ended and that will be deleted automatically, with the number of hubs" values={{ count: expiredTrials.length }} />,
      items: expiredTrials.map(hub => ({
        key: hub.id,
        content: <FormattedMessage id="admin.attentionDeletionDueOn" defaultMessage="{hub}, deletion due {date}" description="A hub on the platform-admin dashboard whose expired trial is due to be deleted automatically; {hub} is its name and {date} the day it becomes due, which can be in the past until the deletion job runs" values={{ hub: hubLink(hub), date: <FormattedDate key="date" value={hub.trial_deletion_due_at!} {...dateFormatOptions} /> }} />,
      })),
    },
    {
      key: 'no-sources',
      failed: hubsQuery.isError,
      severity: 'yellow',
      label: <FormattedMessage id="admin.attentionNoSources" defaultMessage="Hubs with no data sources ({count})" description="Heading on the platform-admin dashboard for hubs that haven’t added any data sources, with the number of hubs" values={{ count: noSources.length }} />,
      items: noSources.map(hub => ({ key: hub.id, content: hubLink(hub) })),
    },
    {
      key: 'document-errors',
      failed: hubsQuery.isError,
      severity: 'pink',
      label: <FormattedMessage id="admin.attentionDocumentErrors" defaultMessage="Hubs with document errors ({count})" description="Heading on the platform-admin dashboard for hubs with documents that failed to sync, with the number of hubs" values={{ count: documentErrors.length }} />,
      items: documentErrors.map(hub => ({
        key: hub.id,
        content: <FormattedMessage id="admin.attentionErrorsInHub" defaultMessage="{hub} ({count, plural, one {# error} other {# errors}})" description="A hub on the platform-admin dashboard with document errors; {hub} is its name and {count} the number of documents with errors" values={{ hub: hubLink(hub), count: hub.document_errors_count }} />,
      })),
    },
    {
      key: 'deletion-scheduled',
      failed: hubsQuery.isError,
      severity: 'yellow',
      label: <FormattedMessage id="admin.attentionDeletionScheduled" defaultMessage="Hubs scheduled for deletion ({count})" description="Heading on the platform-admin dashboard for hubs someone asked to delete, with the number of hubs" values={{ count: deletionScheduled.length }} />,
      items: deletionScheduled.map(hub => ({
        key: hub.id,
        content: <FormattedMessage id="admin.attentionDeletionRequestedOn" defaultMessage="{hub}, requested {date}" description="A hub on the platform-admin dashboard scheduled for deletion; {hub} is its name and {date} the day deletion was requested" values={{ hub: hubLink(hub), date: <FormattedDate key="date" value={hub.deletion_requested_at!} {...dateFormatOptions} /> }} />,
      })),
    },
    {
      key: 'message-reports',
      failed: reportsQuery.isError,
      severity: 'pink',
      link: {
        to: '/platform-admin/message-reports',
        label: <FormattedMessage id="admin.messageReportsLabel" defaultMessage="Message reports" description="Label for links that open the message reports page" />,
      },
      label: <FormattedMessage id="admin.attentionMessageReports" defaultMessage="Message reports in the past 7 days ({count})" description="Heading on the platform-admin dashboard for chatbot messages people reported in the past week, with the number of reports" values={{ count: reportsByHub.reduce((total, hub) => total + hub.count, 0) }} />,
      items: reportsByHub.map(hub => ({
        key: hub.hub_id,
        content: <FormattedMessage id="admin.attentionReportsInHub" defaultMessage="{hub} ({count, plural, one {# report} other {# reports}})" description="A hub on the platform-admin dashboard with recent message reports; {hub} is its name and {count} the number of reports" values={{ hub: hubLink({ id: hub.hub_id, name: hub.hub_name }), count: hub.count }} />,
      })),
    },
  ];

  const userSignals: Signal[] = [
    {
      key: 'pending-approval',
      failed: pendingQuery.isError,
      severity: 'pink',
      link: attentionPageLink('pending-approval'),
      label: <FormattedMessage id="admin.attentionPendingApprovalTitle" defaultMessage="Pending hub approval ({count})" description="Title for the pending approval attention list, also used as its jump link, with the number of people on it" values={{ count: pendingQuery.data?.length ?? 0 }} />,
      items: personItems(pendingQuery.data),
    },
    {
      key: 'unconfirmed',
      failed: unconfirmedQuery.isError,
      severity: 'yellow',
      link: attentionPageLink('unconfirmed'),
      label: <FormattedMessage id="admin.attentionUnconfirmedTitle" defaultMessage="Unconfirmed accounts ({count})" description="Title for the unconfirmed accounts attention list, also used as its jump link, with the number of people on it" values={{ count: unconfirmedQuery.data?.length ?? 0 }} />,
      items: personItems(unconfirmedQuery.data),
    },
    {
      key: 'no-hub',
      failed: noHubQuery.isError,
      severity: 'yellow',
      link: attentionPageLink('no-hub'),
      label: <FormattedMessage id="admin.attentionNoHubTitle" defaultMessage="Not a member of any hub ({count})" description="Title for the no-hub attention list, also used as its jump link, with the number of people on it" values={{ count: noHubQuery.data?.length ?? 0 }} />,
      items: personItems(noHubQuery.data),
    },
    {
      key: 'inactive',
      failed: inactiveQuery.isError,
      severity: 'yellow',
      link: attentionPageLink('inactive'),
      label: <FormattedMessage id="admin.attentionInactiveTitle" defaultMessage="Inactive editors ({count})" description="Title for the inactive editors attention list, also used as its jump link, with the number of people on it" values={{ count: inactiveQuery.data?.users.length ?? 0 }} />,
      items: personItems(inactiveQuery.data?.users),
    },
  ];

  const hubQueries = [hubsQuery, reportsQuery];
  const userQueries = [pendingQuery, unconfirmedQuery, noHubQuery, inactiveQuery];

  return (
    <>
      <SignalSection
        id="hubs-attention"
        title={<FormattedMessage id="admin.hubsNeedingAttentionTitle" defaultMessage="Hubs needing attention" description="Title of the platform-admin dashboard section listing hubs that need follow-up, also used as its jump link" />}
        signals={hubSignals}
        loading={hubQueries.some(query => query.isPending)}
      />
      <SignalSection
        id="users-attention"
        title={<FormattedMessage id="admin.usersNeedingAttentionTitle" defaultMessage="Users needing attention" description="Title of the platform-admin dashboard section listing people who need follow-up, also used as its jump link" />}
        signals={userSignals}
        loading={userQueries.some(query => query.isPending)}
      />
    </>
  );
};

export default NeedsAttention;
