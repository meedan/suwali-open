import { FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import type { AdminUserActivityEvent, AdminUserActivityEventType } from '@services/AdminService';

import ActivityTimeline from './ActivityTimeline';

const eventLabel = (type: AdminUserActivityEventType) => {
  switch (type) {
    case 'account_created':
      return <FormattedMessage id="admin.userDetailActivityAccountCreated" defaultMessage="Account created" description="Activity-timeline event label for a user account being created" />;
    case 'email_confirmed':
      return <FormattedMessage id="admin.userDetailActivityEmailConfirmed" defaultMessage="Email confirmed" description="Activity-timeline event label for a user confirming their email address" />;
    case 'email_changed':
      return <FormattedMessage id="admin.userDetailActivityEmailChanged" defaultMessage="Email changed" description="Activity-timeline event label for a user’s email address changing" />;
    case 'password_reset_requested':
      return <FormattedMessage id="admin.userDetailActivityPasswordResetRequested" defaultMessage="Password reset requested" description="Activity-timeline event label for a password reset email being requested for a user" />;
    case 'password_changed':
      return <FormattedMessage id="admin.userDetailActivityPasswordChanged" defaultMessage="Password changed" description="Activity-timeline event label for a user’s password being changed or reset" />;
    case 'account_locked':
      return <FormattedMessage id="admin.userDetailActivityAccountLocked" defaultMessage="Account locked" description="Activity-timeline event label for a user account being locked after too many failed sign-in attempts" />;
    case 'account_unlocked':
      return <FormattedMessage id="admin.userDetailActivityAccountUnlocked" defaultMessage="Account unlocked" description="Activity-timeline event label for a locked user account being unlocked" />;
    case 'write_access_granted':
      return <FormattedMessage id="admin.userDetailActivityWriteAccessGranted" defaultMessage="Platform admin write access granted" description="Activity-timeline event label for a user being allowed to make changes in platform-admin" />;
    case 'write_access_revoked':
      return <FormattedMessage id="admin.userDetailActivityWriteAccessRevoked" defaultMessage="Platform admin write access removed" description="Activity-timeline event label for a user no longer being allowed to make changes in platform-admin" />;
    case 'hub_join_requested':
      return <FormattedMessage id="admin.userDetailActivityJoinRequested" defaultMessage="Asked to join" description="Activity-timeline event label for a user asking to join a hub, which a hub admin then has to approve" />;
    case 'hub_joined':
      return <FormattedMessage id="admin.userDetailActivityJoined" defaultMessage="Joined hub" description="Activity-timeline event label for a user becoming a member of a hub" />;
    case 'hub_join_approved':
      return <FormattedMessage id="admin.userDetailActivityJoinApproved" defaultMessage="Request to join approved" description="Activity-timeline event label for a hub admin approving a user’s request to join the hub" />;
    case 'hub_role_changed':
      return <FormattedMessage id="admin.userDetailActivityRoleChanged" defaultMessage="Role changed" description="Activity-timeline event label for a user’s role in a hub changing, such as from editor to admin" />;
    case 'hub_membership_removed':
      return <FormattedMessage id="admin.userDetailActivityMembershipRemoved" defaultMessage="Removed from hub" description="Activity-timeline event label for a user leaving or being removed from a hub" />;
    case 'hub_deleted':
      return <FormattedMessage id="admin.hubDetailActivityHubDeleted" defaultMessage="Hub deleted" description="Activity-timeline event label for a hub being permanently deleted" />;
    case 'invited':
      return <FormattedMessage id="admin.userDetailActivityInvited" defaultMessage="Invited" description="Activity-timeline event label for a user being invited to join a hub" />;
    case 'invitation_accepted':
      return <FormattedMessage id="admin.userDetailActivityInvitationAccepted" defaultMessage="Invitation accepted" description="Activity-timeline event label for a user accepting an invitation to join a hub" />;
    case 'invitation_cancelled':
      return <FormattedMessage id="admin.userDetailActivityInvitationCanceled" defaultMessage="Invitation canceled" description="Activity-timeline event label for an invitation to join a hub being canceled before it was accepted" />;
  }
};

const hubCell = ({ hub }: AdminUserActivityEvent) => {
  if (!hub) return '—';
  return (
    <Link to={hub.deleted ? `/platform-admin/hubs/${hub.id}/deleted` : `/platform-admin/hubs/${hub.id}`}>
      {hub.name ?? `#${hub.id}`}
    </Link>
  );
};

interface UserActivityTimelineProps {
  events: AdminUserActivityEvent[];
  pending?: boolean;
  onOpen?: () => void;
}

const UserActivityTimeline = (props: UserActivityTimelineProps) => (
  <ActivityTimeline
    {...props}
    eventLabel={(event) => eventLabel(event.type)}
    renderHub={hubCell}
    emptyMessage={
      <FormattedMessage
        id="admin.userDetailActivityEmpty"
        defaultMessage="No recorded activity for this user"
        description="Shown when a user has no activity-timeline events, e.g. one that predates the audit log"
      />
    }
  />
);

export default UserActivityTimeline;
