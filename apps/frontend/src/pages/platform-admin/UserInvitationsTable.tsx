import clsx from 'clsx';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { dateFormatOptions } from '@helpers/platform-admin';

import type { AdminUserDetail } from '@services/AdminService';

import Icon from '@ui-components/layout/Icon';

import EnterHubButton from './EnterHubButton';
import styles from './HubDetails.module.css';
import adminStyles from './PlatformAdmin.module.css';

interface UserInvitationsTableProps {
  invitations: AdminUserDetail['invitations'];
}

const UserInvitationsTable = ({ invitations }: UserInvitationsTableProps) => (
  <section>
    <FormattedMessage
      id="admin.userDetailInvitationsTitle"
      defaultMessage="Invitations ({count})"
      description="Title for the section on the platform-admin user detail page that lists every invitation sent to the user’s email address, with count"
      tagName="h2"
      values={{ count: invitations.length }}
    />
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
              id="admin.userDetailInvitationsColumnRole"
              defaultMessage="Role"
              description="Column header on the platform-admin user detail page for the role an invitation to join a hub gives"
              tagName="th"
            />
            <FormattedMessage
              id="admin.userDetailInvitationsColumnInvitedBy"
              defaultMessage="Invited by"
              description="Column header on the platform-admin user detail page for the hub admin who last sent an invitation to the user"
              tagName="th"
            />
            <th className={adminStyles.dateColumn}>
              <FormattedMessage
                id="admin.userDetailInvitationsColumnInvited"
                defaultMessage="Invited"
                description="Column header on the platform-admin user detail page for the date the user was first invited to a hub"
              />
            </th>
            <FormattedMessage
              id="admin.userDetailInvitationsColumnStatus"
              defaultMessage="Status"
              description="Column header on the platform-admin user detail page for whether an invitation was accepted, is still pending, or expired"
              tagName="th"
            />
            <th className={adminStyles.enterHub} />
          </tr>
        </thead>
        <tbody>
          {invitations.map(invitation => (
            <tr key={invitation.id}>
              <td>
                <Link to={`/platform-admin/hubs/${invitation.hub.id}`}>{invitation.hub.name}</Link>
              </td>
              <td>
                {invitation.role === 'admin'
                  ? <FormattedMessage id="global.admin" defaultMessage="Admin" description="Label for admin role" />
                  : <FormattedMessage id="global.editor" defaultMessage="Editor" description="Label for editor role" />
                }
              </td>
              <td>
                {invitation.invited_by
                  ? <Link to={`/platform-admin/users/${invitation.invited_by.id}`}>{invitation.invited_by.name || invitation.invited_by.email}</Link>
                  : '—'
                }
              </td>
              <td className={adminStyles.dateColumn}>
                <FormattedDate value={invitation.created_at} {...dateFormatOptions} />
              </td>
              <td className={clsx({ [adminStyles.statusPink]: !invitation.accepted_at && invitation.expired })}>
                {invitation.accepted_at ? (
                  <FormattedMessage
                    id="admin.userDetailInvitationAccepted"
                    defaultMessage="<strong>Accepted:</strong> {date}"
                    description="Status on the platform-admin user detail page of an invitation the user accepted; {date} is a date such as Dec 1, 2026"
                    values={{
                      date: <FormattedDate key="date" value={invitation.accepted_at} {...dateFormatOptions} />,
                      strong: chunks => <strong key="strong">{chunks}</strong>,
                    }}
                  />
                ) : invitation.expired ? (
                  <small className={styles.editorStatus}>
                    <FormattedMessage
                      id="admin.userDetailInvitationExpired"
                      defaultMessage="{icon}<strong>Expired:</strong> {date}"
                      description="Status on the platform-admin user detail page of an invitation the user never accepted before its link stopped working; {date} is a date such as Dec 1, 2026"
                      values={{
                        icon: <Icon key="icon" aria-hidden id="error_filled" />,
                        date: <FormattedDate key="date" value={invitation.expires_at} {...dateFormatOptions} />,
                        strong: chunks => <strong key="strong">{chunks}</strong>,
                      }}
                    />
                  </small>
                ) : (
                  <FormattedMessage
                    id="admin.userDetailInvitationPending"
                    defaultMessage="<strong>Pending, link expires:</strong> {date}"
                    description="Status on the platform-admin user detail page of an invitation not yet accepted; {date} is when its link stops working, such as Dec 1, 2026"
                    values={{
                      date: <FormattedDate key="date" value={invitation.expires_at} {...dateFormatOptions} />,
                      strong: chunks => <strong key="strong">{chunks}</strong>,
                    }}
                  />
                )}
              </td>
              <td className={adminStyles.enterHub}>
                <EnterHubButton hubId={invitation.hub.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

export default UserInvitationsTable;
