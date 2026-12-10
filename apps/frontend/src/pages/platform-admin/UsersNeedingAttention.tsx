import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useQuery } from '@tanstack/react-query';

import { fetchInactiveUsers, fetchUnconfirmedUsers, fetchUsersPendingApproval, fetchUsersWithNoHub } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import AttentionList from './AttentionList';
import styles from './Dashboard.module.css';
import PageHeader from './PageHeader';

const messages = defineMessages({
  jumpLinksLabel: {
    id: 'admin.jumpLinksLabel',
    defaultMessage: 'Page sections',
    description: 'Accessible label for the jump links to the sections of a platform-admin page',
  },
});

const UsersNeedingAttention = () => {
  const intl = useIntl();

  usePageTitle(
    <FormattedMessage
      id="global.usersNeedingAttention"
      defaultMessage="Users needing attention"
      description="Reusable name of the platform-admin page listing people who may need help from support, used as its title and in links to it"
    />
  );

  const { data: unconfirmedUsers } = useQuery({
    queryKey: ['/admin/users/unconfirmed'],
    queryFn: fetchUnconfirmedUsers,
    staleTime: 5 * 60 * 1000
  });

  const { data: usersWithNoHub } = useQuery({
    queryKey: ['/admin/users/no-hub'],
    queryFn: fetchUsersWithNoHub,
    staleTime: 5 * 60 * 1000
  });

  const { data: usersPendingApproval } = useQuery({
    queryKey: ['/admin/users/pending-approval'],
    queryFn: fetchUsersPendingApproval,
    staleTime: 5 * 60 * 1000
  });

  const { data: inactiveUsers } = useQuery({
    queryKey: ['/admin/users/inactive'],
    queryFn: fetchInactiveUsers,
    staleTime: 5 * 60 * 1000
  });

  const pendingApprovalTitle = (
    <FormattedMessage
      id="admin.attentionPendingApprovalTitle"
      defaultMessage="Pending hub approval ({count})"
      description="Title for the pending approval attention list, also used as its jump link, with the number of people on it"
      values={{ count: usersPendingApproval?.length ?? 0 }}
    />
  );

  const unconfirmedTitle = (
    <FormattedMessage
      id="admin.attentionUnconfirmedTitle"
      defaultMessage="Unconfirmed accounts ({count})"
      description="Title for the unconfirmed accounts attention list, also used as its jump link, with the number of people on it"
      values={{ count: unconfirmedUsers?.length ?? 0 }}
    />
  );

  const noHubTitle = (
    <FormattedMessage
      id="admin.attentionNoHubTitle"
      defaultMessage="Not a member of any hub ({count})"
      description="Title for the no-hub attention list, also used as its jump link, with the number of people on it"
      values={{ count: usersWithNoHub?.length ?? 0 }}
    />
  );

  const inactiveTitle = (
    <FormattedMessage
      id="admin.attentionInactiveTitle"
      defaultMessage="Inactive editors ({count})"
      description="Title for the inactive editors attention list, also used as its jump link, with the number of people on it"
      values={{ count: inactiveUsers?.users.length ?? 0 }}
    />
  );

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="global.usersNeedingAttention"
            defaultMessage="Users needing attention"
            description="Reusable name of the platform-admin page listing people who may need help from support, used as its title and in links to it"
          />
        )}
      />
      <nav aria-label={intl.formatMessage(messages.jumpLinksLabel)} className={styles.jumpLinks}>
        <ol>
          <li><a href="#pending-approval">{pendingApprovalTitle}</a></li>
          <li><a href="#unconfirmed">{unconfirmedTitle}</a></li>
          <li><a href="#no-hub">{noHubTitle}</a></li>
          <li><a href="#inactive">{inactiveTitle}</a></li>
        </ol>
      </nav>
      <AttentionList
        id="pending-approval"
        iconId="error_filled"
        iconClassName={styles.attentionIconPink}
        title={pendingApprovalTitle}
        description={
          <FormattedMessage
            id="admin.attentionPendingApprovalDescription"
            defaultMessage="Users who have requested to join a hub but have not been approved"
            description="Description for the pending approval attention list"
          />
        }
        users={usersPendingApproval}
        showHub
      />
      <AttentionList
        id="unconfirmed"
        iconId="countdown_filled"
        iconClassName={styles.attentionIconYellow}
        title={unconfirmedTitle}
        description={
          <FormattedMessage
            id="admin.attentionUnconfirmedDescription"
            defaultMessage="Users who have not confirmed their email address"
            description="Description for the unconfirmed accounts attention list"
          />
        }
        users={unconfirmedUsers}
        showHub
        deleteAction={{ invalidateQueryKey: ['/admin/users/unconfirmed'] }}
      />
      <AttentionList
        id="no-hub"
        iconId="triangle_dashed"
        iconClassName={styles.attentionIconOrange}
        title={noHubTitle}
        description={
          <FormattedMessage
            id="admin.attentionNoHubDescription"
            defaultMessage="Users who have registered but are not a member of any hub"
            description="Description for the no-hub attention list"
          />
        }
        users={usersWithNoHub}
        showHub={false}
        deleteAction={{ invalidateQueryKey: ['/admin/users/no-hub'] }}
      />
      <AttentionList
        id="inactive"
        iconId="user_circle_dashed"
        iconClassName={styles.attentionIconGray}
        title={inactiveTitle}
        description={
          typeof inactiveUsers?.threshold_days === 'number' ? (
            <FormattedMessage
              id="admin.attentionInactiveDescription"
              defaultMessage="{days, plural, one {Editors who have not used Suwali in the past day} other {Editors who have not used Suwali in the past # days}}"
              description="Description for the inactive editors attention list, where {days} is the number of days of inactivity"
              values={{ days: inactiveUsers.threshold_days }}
            />
          ) : null
        }
        users={inactiveUsers?.users}
        showHub
      />
    </main>
  );
};

export default UsersNeedingAttention;
