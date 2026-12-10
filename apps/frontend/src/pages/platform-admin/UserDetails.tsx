import type { ReactNode } from 'react';
import { useState } from 'react';
import { defineMessages, FormattedDate, FormattedMessage, FormattedTime, useIntl } from 'react-intl';
import { useParams } from 'react-router';
import { useQueries } from '@tanstack/react-query';

import { isUnavailableError } from '@helpers/http';
import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchAdminUserActivity, fetchAdminUserDetail } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import Avatar from '@ui-components/layout/Avatar';
import { PanelLoading } from '@ui-components/layout/LoadingIndicator';

import CopyToClipboardButton from '@components/CopyToClipboardButton';

import styles from './HubDetails.module.css';
import PageHeader from './PageHeader';
import StatusValue from './StatusValue';
import UserActivityTimeline from './UserActivityTimeline';
import UserHubsTable from './UserHubsTable';
import UserInvitationsTable from './UserInvitationsTable';
import UserMilestoneProgress from './UserMilestoneProgress';

const messages = defineMessages({
  backLink: {
    id: 'global.users',
    defaultMessage: 'Users',
    description: 'Reusable name of the platform-admin page for finding people by name or email, used as its title and in links to it',
  },
  copyUserIdSuccess: {
    id: 'admin.userDetail.copyUserIdSuccess',
    defaultMessage: 'User ID copied to clipboard.',
    description: 'Toast shown when the user ID is copied to the clipboard from the platform-admin user detail page',
  },
});

const optionalDate = (value: string | null) => (value ? <FormattedDate value={value} {...dateFormatOptions} /> : '—');

const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

const UserDetails = () => {
  const { userId } = useParams<{ userId: string }>();
  const intl = useIntl();

  const [activityRequested, setActivityRequested] = useState(false);

  const [userQuery, activityQuery] = useQueries({
    queries: [
      { queryKey: ['/admin/users', userId], queryFn: () => fetchAdminUserDetail(Number(userId)), enabled: !!userId, staleTime: 5 * 60 * 1000, throwOnError: isUnavailableError },
      { queryKey: ['/admin/users', userId, 'activity'], queryFn: () => fetchAdminUserActivity(Number(userId)), enabled: !!userId && activityRequested, staleTime: 5 * 60 * 1000 },
    ],
  });
  const user = userQuery.data;

  usePageTitle(<>{user ? (user.name || user.email) : ''}</>);

  if (!user) return <PanelLoading appLevel />;

  return (
    <main className={styles.adminHubDetailContainer}>
      <PageHeader
        title={user.name || user.email}
        subtitle={user.name && user.email}
        upLink={{ to: '/platform-admin/users', label: intl.formatMessage(messages.backLink) }}
        leading={(
          <>
            <CopyToClipboardButton
              label={`#${user.id}`}
              size="large"
              themeMode
              variant="filled"
              value={String(user.id)}
              successMessage={intl.formatMessage(messages.copyUserIdSuccess)}
            />
            <Avatar size="large" stroke name={user.name} email={user.email} picture={user.profile_picture_url} />
          </>
        )}
      />

      <UserMilestoneProgress milestones={user.milestones} />
      <div className={styles.sections}>
        <section>
          <FormattedMessage
            id="admin.userDetailAccountTitle"
            defaultMessage="Account"
            description="Title for the section on the platform-admin user detail page about the user’s account"
            tagName="h2"
          />
          <dl>
            {!user.confirmed && (
              <Row label={<FormattedMessage id="admin.userDetailEmail" defaultMessage="Email" description="Label on the platform-admin user detail page for whether the user confirmed their email address" />}>
                <StatusValue status="yellow">
                  {user.confirmation_sent_at ? (
                    <FormattedMessage
                      id="admin.userDetailEmailUnconfirmedSent"
                      defaultMessage="Awaiting confirmation, email sent {date}"
                      description="Shown on the platform-admin user detail page when the user hasn’t confirmed their email address; {date} is when the confirmation email was sent, such as Dec 1, 2026"
                      values={{ date: <FormattedDate key="date" value={user.confirmation_sent_at} {...dateFormatOptions} /> }}
                    />
                  ) : (
                    <FormattedMessage id="admin.userDetailEmailUnconfirmed" defaultMessage="Awaiting confirmation" description="Shown on the platform-admin user detail page when the user hasn’t confirmed their email address" />
                  )}
                </StatusValue>
              </Row>
            )}
            {user.unconfirmed_email && (
              <Row label={<FormattedMessage id="admin.userDetailPendingEmail" defaultMessage="New email awaiting confirmation" description="Label on the platform-admin user detail page for an email address the user changed to but hasn’t confirmed yet" />}>
                {user.unconfirmed_email}
              </Row>
            )}
            {user.failed_attempts > 0 && (
              <Row label={<FormattedMessage id="admin.userDetailSignIn" defaultMessage="Sign-in" description="Label on the platform-admin user detail page for failed attempts to sign in to the account" />}>
                {user.locked_until ? (
                  <StatusValue status="pink">
                    <FormattedMessage
                      id="admin.userDetailFailedAttemptsLocked"
                      defaultMessage="{count, plural, one {# failed attempt since the last successful sign-in, locked until {time}} other {# failed attempts since the last successful sign-in, locked until {time}}}"
                      description="Shown on the platform-admin user detail page when too many failed sign-in attempts have locked the account; {time} is when the lock lifts on its own, such as 2:32 PM"
                      values={{ count: user.failed_attempts, time: <FormattedTime key="time" value={user.locked_until} /> }}
                    />
                  </StatusValue>
                ) : (
                  <FormattedMessage
                    id="admin.userDetailFailedAttempts"
                    defaultMessage="{count, plural, one {# failed attempt since the last successful sign-in} other {# failed attempts since the last successful sign-in}}"
                    description="Shown on the platform-admin user detail page when signing in to the account has failed, which usually means the person needs to reset their password"
                    values={{ count: user.failed_attempts }}
                  />
                )}
              </Row>
            )}
            <Row label={<FormattedMessage id="admin.usersTableLastLogin" defaultMessage="Last sign-in" description="Column header for the date a user last signed in" />}>
              {optionalDate(user.last_login_at)}
            </Row>
            <Row label={<FormattedMessage id="admin.usersTableLastActive" defaultMessage="Last active" description="Column header for the date a user last used the application" />}>
              {optionalDate(user.last_active_at)}
            </Row>
            <Row label={<FormattedMessage id="admin.userDetailPasswordChanged" defaultMessage="Password changed" description="Label on the platform-admin user detail page for the date the user last changed their password" />}>
              {optionalDate(user.password_changed_at)}
            </Row>
            {user.super_admin && (
              <Row label={<FormattedMessage id="admin.userDetailPlatformAdmin" defaultMessage="Platform admin" description="Label on the platform-admin user detail page for the user’s own access to platform-admin" />}>
                {user.admin_write_access
                  ? <FormattedMessage id="admin.userDetailWriteAccess" defaultMessage="Write access" description="Shown on the platform-admin user detail page when the user is a platform admin who can make changes" />
                  : <FormattedMessage id="admin.userDetailReadOnly" defaultMessage="Read-only" description="Shown on the platform-admin user detail page when the user is a platform admin who can only view" />
                }
              </Row>
            )}
          </dl>
        </section>
      </div>
      <UserHubsTable memberships={user.memberships} />
      {user.invitations.length > 0 && <UserInvitationsTable invitations={user.invitations} />}
      <UserActivityTimeline events={activityQuery.data ?? []} pending={activityQuery.isPending} onOpen={() => setActivityRequested(true)} />
    </main>
  );
};

export default UserDetails;
