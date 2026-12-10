import clsx from 'clsx';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { dateFormatOptions } from '@helpers/platform-admin';

import type { AdminUserDetail } from '@services/AdminService';

import EmptyState from '@ui-components/layout/EmptyState';
import Icon from '@ui-components/layout/Icon';

import EnterHubButton from './EnterHubButton';
import styles from './HubDetails.module.css';
import adminStyles from './PlatformAdmin.module.css';

interface UserHubsTableProps {
  memberships: AdminUserDetail['memberships'];
}

const UserHubsTable = ({ memberships }: UserHubsTableProps) => (
  <section>
    <FormattedMessage
      id="admin.userDetailHubsTitle"
      defaultMessage="Hubs ({count})"
      description="Title for the section on the platform-admin user detail page that lists the hubs the user is a member of, with count"
      tagName="h2"
      values={{ count: memberships.length }}
    />
    {memberships.length === 0 ? (
      <EmptyState
        layout="list"
        message={
          <FormattedMessage
            id="admin.userDetailNoHubs"
            defaultMessage="Not a member of any hub"
            description="Shown on the platform-admin user detail page when the user belongs to no hub"
          />
        }
      />
    ) : (
      <div className={adminStyles.tableWrapper}>
        <table>
          <thead>
            <tr>
              <FormattedMessage
                id="global.hub"
                defaultMessage="Hub"
                description="Reusable label or title for the word hub that describes an organization’s workspace"
                tagName="th"
              />
              <FormattedMessage
                id="admin.userDetailHubsColumnRole"
                defaultMessage="Role"
                description="Column header on the platform-admin user detail page for the user’s role in a hub"
                tagName="th"
              />
              <FormattedMessage
                id="admin.userDetailHubsColumnMembership"
                defaultMessage="Membership"
                description="Column header on the platform-admin user detail page for whether the user’s membership of a hub is approved"
                tagName="th"
              />
              <th className={adminStyles.dateColumn}>
                <FormattedMessage
                  id="admin.userDetailHubsColumnJoined"
                  defaultMessage="Joined"
                  description="Column header on the platform-admin user detail page for the date the user joined or asked to join a hub"
                />
              </th>
              <FormattedMessage
                id="admin.userDetailHubsColumnJoinedVia"
                defaultMessage="Joined via"
                description="Column header on the platform-admin user detail page for how the user joined a hub, such as through an emailed invitation"
                tagName="th"
              />
              <th className={adminStyles.enterHub} />
            </tr>
          </thead>
          <tbody>
            {memberships.map(membership => (
              <tr key={membership.id}>
                <td>
                  <Link to={`/platform-admin/hubs/${membership.hub.id}`}>{membership.hub.name}</Link>
                  {membership.hub.deletion_requested_at && (
                    <small className={styles.editorStatus}>
                      <Icon id="trash" aria-hidden />
                      <FormattedMessage
                        id="admin.userDetailHubDeletionScheduled"
                        defaultMessage="Deletion scheduled"
                        description="Shown beside a hub on the platform-admin user detail page when that hub is flagged for deletion"
                      />
                    </small>
                  )}
                </td>
                <td>
                  {membership.role === 'admin'
                    ? <FormattedMessage id="global.admin" defaultMessage="Admin" description="Label for admin role" />
                    : <FormattedMessage id="global.editor" defaultMessage="Editor" description="Label for editor role" />
                  }
                </td>
                <td className={clsx({ [adminStyles.statusPink]: !membership.approved })}>
                  {membership.approved ? (
                    <FormattedMessage
                      id="admin.userDetailMembershipApproved"
                      defaultMessage="Approved"
                      description="Shown on the platform-admin user detail page when the user’s membership of a hub is approved"
                    />
                  ) : (
                    <small className={styles.editorStatus}>
                      <FormattedMessage
                        id="global.awaitingAccountApproval"
                        defaultMessage="{icon}<strong>Awaiting account approval</strong>"
                        description="Label and icon showing that this membership must be approved by an admin"
                        values={{
                          strong: chunks => <strong key="s">{chunks}</strong>,
                          icon: <Icon key="icon" aria-hidden id="error_filled" />,
                        }}
                      />
                    </small>
                  )}
                </td>
                <td className={adminStyles.dateColumn}>
                  <FormattedDate value={membership.created_at} {...dateFormatOptions} />
                </td>
                <td>
                  {membership.joined_via_invitation
                    ? <FormattedMessage id="admin.userDetailJoinedViaInvitation" defaultMessage="Invitation" description="Shown in the Joined via column on the platform-admin user detail page when the user joined a hub by accepting an emailed invitation" />
                    : '—'
                  }
                </td>
                <td className={adminStyles.enterHub}>
                  <EnterHubButton hubId={membership.hub.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

export default UserHubsTable;
