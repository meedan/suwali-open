import { FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import type { AdminHubActivityEvent, AdminHubActivityEventType } from '@services/AdminService';

import ActivityTimeline from './ActivityTimeline';

const eventLabel = (type: AdminHubActivityEventType) => {
  switch (type) {
    case 'hub_created':
      return <FormattedMessage id="admin.hubDetailActivityHubCreated" defaultMessage="Hub created" description="Activity-timeline event label for a hub being created" />;
    case 'hub_deleted':
      return <FormattedMessage id="admin.hubDetailActivityHubDeleted" defaultMessage="Hub deleted" description="Activity-timeline event label for a hub being permanently deleted" />;
    case 'plan_changed':
      return <FormattedMessage id="admin.hubDetailActivityPlanChanged" defaultMessage="Plan changed" description="Activity-timeline event label for a hub changing plan" />;
    case 'deletion_requested':
      return <FormattedMessage id="admin.hubDetailActivityDeletionRequested" defaultMessage="Deletion requested" description="Activity-timeline event label for a hub being flagged for deletion" />;
    case 'membership_added':
      return <FormattedMessage id="admin.hubDetailActivityMembershipAdded" defaultMessage="Member added" description="Activity-timeline event label for a member joining the hub" />;
    case 'membership_removed':
      return <FormattedMessage id="admin.hubDetailActivityMembershipRemoved" defaultMessage="Member removed" description="Activity-timeline event label for a member leaving the hub" />;
    case 'source_added':
      return <FormattedMessage id="admin.hubDetailActivitySourceAdded" defaultMessage="Data source added" description="Activity-timeline event label for a data source being added" />;
    case 'source_removed':
      return <FormattedMessage id="admin.hubDetailActivitySourceRemoved" defaultMessage="Data source removed" description="Activity-timeline event label for a data source being removed" />;
    case 'document_first_synced':
      return <FormattedMessage id="admin.hubDetailActivityDocumentFirstSynced" defaultMessage="First document synced" description="Activity-timeline event label for the hub’s first document ever finishing sync" />;
    case 'messaging_connected':
      return <FormattedMessage id="admin.hubDetailActivityMessagingConnected" defaultMessage="Messaging connected" description="Activity-timeline event label for a messaging platform being connected" />;
    case 'messaging_disconnected':
      return <FormattedMessage id="admin.hubDetailActivityMessagingDisconnected" defaultMessage="Messaging disconnected" description="Activity-timeline event label for a messaging platform being disconnected" />;
    case 'trial_dates_changed':
      return <FormattedMessage id="admin.hubDetailActivityTrialDatesChanged" defaultMessage="Trial dates changed" description="Activity-timeline event label for a hub’s trial start or end date being edited" />;
    case 'custom_limits_changed':
      return <FormattedMessage id="admin.hubDetailActivityCustomLimitsChanged" defaultMessage="Custom limit changed" description="Activity-timeline event label for a hub’s custom plan limits being edited" />;
    case 'feature_flag_changed':
      return <FormattedMessage id="admin.hubDetailActivityFeatureFlagChanged" defaultMessage="Feature flag changed" description="Activity-timeline event label for a hub’s feature flag being toggled" />;
    case 'trial_emails_toggled':
      return <FormattedMessage id="admin.hubDetailActivityTrialEmailsToggled" defaultMessage="Trial emails toggled" description="Activity-timeline event label for a hub’s trial drip emails being enabled or disabled" />;
  }
};

interface HubActivityTimelineProps {
  events: AdminHubActivityEvent[];
  pending?: boolean;
  onOpen?: () => void;
}

const HubActivityTimeline = (props: HubActivityTimelineProps) => (
  <ActivityTimeline
    {...props}
    eventLabel={(event) => eventLabel(event.type)}
    renderDetail={(event) => (event.member_id
      ? <Link to={`/platform-admin/users/${event.member_id}`}>{event.detail}</Link>
      : event.detail ?? '—')}
    emptyMessage={
      <FormattedMessage
        id="admin.hubDetailActivityEmpty"
        defaultMessage="No recorded activity for this hub"
        description="Shown when a hub has no activity-timeline events, e.g. one that predates the audit log"
      />
    }
  />
);

export default HubActivityTimeline;
