import { FormattedMessage } from 'react-intl';

import type { AdminHubMilestones } from '@services/AdminService';

import { deriveMilestones, type MilestoneKey } from './hubMilestones';
import MilestoneProgress from './MilestoneProgress';

const milestoneLabel = (key: MilestoneKey) => {
  switch (key) {
    case 'hub_created':
      return <FormattedMessage id="admin.hubDetailMilestoneHubCreated" defaultMessage="Hub created" description="Milestone label for a hub being created" />;
    case 'source_added':
      return <FormattedMessage id="admin.hubDetailMilestoneSourceAdded" defaultMessage="Data source added" description="Milestone label for the hub’s first data source being added" />;
    case 'second_editor_joined':
      return <FormattedMessage id="admin.hubDetailMilestoneSecondEditorJoined" defaultMessage="Second editor joined" description="Milestone label for a second team member joining the hub, i.e. team growth beyond the creator" />;
    case 'messaging_connected':
      return <FormattedMessage id="admin.hubDetailMilestoneMessagingConnected" defaultMessage="Messaging connected" description="Milestone label for the hub’s first messaging platform being connected" />;
    case 'converted_to_paid':
      return <FormattedMessage id="admin.hubDetailMilestoneConvertedToPaid" defaultMessage="Converted to paid" description="Milestone label for the hub upgrading from a free plan to a paid one" />;
  }
};

interface HubMilestoneProgressProps {
  hub: { created_at: string; milestones: AdminHubMilestones };
}

const HubMilestoneProgress = ({ hub }: HubMilestoneProgressProps) => {
  return (
    <MilestoneProgress
      milestones={deriveMilestones(hub).map(milestone => ({ ...milestone, label: milestoneLabel(milestone.key) }))}
      notYetLabel={
        <FormattedMessage
          id="admin.hubDetailMilestoneNotYet"
          defaultMessage="Not yet"
          description="Shown for a milestone the hub has not reached yet, styled as the page’s “worth checking” status"
        />
      }
      elapsedLabel={days => days === 0 ? (
        <FormattedMessage
          id="admin.hubDetailMilestoneSameDay"
          defaultMessage="Same day"
          description="Shown when a milestone was reached on the same day the hub was created"
        />
      ) : (
        <FormattedMessage
          id="admin.hubDetailMilestoneDaysAfterCreation"
          defaultMessage="{days, plural, one {# day after creation} other {# days after creation}}"
          description="Elapsed time between hub creation and a later milestone being reached"
          values={{days}}
        />
      )}
    />
  );
};

export default HubMilestoneProgress;
