import clsx from 'clsx';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { dateFormatOptions } from '@helpers/platform-admin';

import type { AdminHubInvitation } from '@services/AdminService';

import Icon from '@ui-components/layout/Icon';

import styles from './HubDetails.module.css';
import adminStyles from './PlatformAdmin.module.css';

interface HubInvitationsTableProps {
  invitations: AdminHubInvitation[];
}

const HubInvitationsTable = ({ invitations }: HubInvitationsTableProps) => (
  <section>
    <FormattedMessage
      id="admin.hubDetailInvitationsTitle"
      defaultMessage="Pending invitations ({count})"
      description="Title for the section on the hub detail page that lists invitations to join the hub nobody has accepted yet, with count"
      tagName="h2"
      values={{ count: invitations.length }}
    />
    <div className={adminStyles.tableWrapper}>
      <table>
        <thead>
          <tr>
            <FormattedMessage
              id="global.email"
              defaultMessage="Email"
              description="Reusable email label"
              tagName="th"
            />
            <FormattedMessage
              id="admin.hubDetailEditorsColumnRole"
              defaultMessage="Role"
              description="Column header for role in the hub editors table"
              tagName="th"
            />
            <FormattedMessage
              id="admin.hubDetailInvitationsColumnInvitedBy"
              defaultMessage="Invited by"
              description="Column header in the hub detail page’s pending invitations table for the hub admin who last sent the invitation"
              tagName="th"
            />
            <th className={adminStyles.dateColumn}>
              <FormattedMessage
                id="admin.hubDetailInvitationsColumnInvited"
                defaultMessage="Invited"
                description="Column header in the hub detail page’s pending invitations table for the date the person was first invited"
              />
            </th>
            <th className={adminStyles.dateColumn}>
              <FormattedMessage
                id="admin.hubDetailInvitationsColumnLinkExpires"
                defaultMessage="Link expires"
                description="Column header in the hub detail page’s pending invitations table for the date the emailed invitation link stops working"
              />
            </th>
          </tr>
        </thead>
        <tbody>
          {invitations.map(invitation => (
            <tr key={invitation.id}>
              <td>
                {invitation.user_id
                  ? <Link to={`/platform-admin/users/${invitation.user_id}`}>{invitation.email}</Link>
                  : invitation.email
                }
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
              <td className={clsx(adminStyles.dateColumn, { [adminStyles.statusPink]: invitation.expired })}>
                {invitation.expired ? (
                  <small className={styles.editorStatus}>
                    <FormattedMessage
                      id="admin.hubDetailInvitationsExpired"
                      defaultMessage="{icon}<strong>Expired:</strong> {date}"
                      description="Shown in the hub detail page’s pending invitations table when an invitation link has stopped working; {date} is a date such as Dec 1, 2026"
                      values={{
                        icon: <Icon key="icon" aria-hidden id="error_filled" />,
                        date: <FormattedDate key="date" value={invitation.expires_at} {...dateFormatOptions} />,
                        strong: chunks => <strong key="strong">{chunks}</strong>,
                      }}
                    />
                  </small>
                ) : (
                  <FormattedDate value={invitation.expires_at} {...dateFormatOptions} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);

export default HubInvitationsTable;
