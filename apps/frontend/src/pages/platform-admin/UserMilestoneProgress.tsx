import { FormattedMessage } from 'react-intl';

import type { AdminUserDetail } from '@services/AdminService';

import MilestoneProgress, { type MilestoneStep } from './MilestoneProgress';

interface UserMilestoneProgressProps {
  milestones: AdminUserDetail['milestones'];
}

const UserMilestoneProgress = ({ milestones }: UserMilestoneProgressProps) => {
  const invited = milestones.invited_at !== null;

  const steps: MilestoneStep[] = [
    ...(invited ? [{
      key: 'invited',
      label: <FormattedMessage id="admin.userDetailMilestoneInvited" defaultMessage="Invited" description="Milestone label on the platform-admin user detail page for the first invitation the person received before they had an account" />,
      at: milestones.invited_at,
    }] : []),
    {
      key: 'account_created',
      label: <FormattedMessage id="admin.userDetailMilestoneAccountCreated" defaultMessage="Account created" description="Milestone label on the platform-admin user detail page for the user’s account being created" />,
      at: milestones.account_created_at,
    },
    {
      key: 'email_confirmed',
      label: <FormattedMessage id="admin.userDetailMilestoneEmailConfirmed" defaultMessage="Email confirmed" description="Milestone label on the platform-admin user detail page for the user confirming their email address" />,
      at: milestones.email_confirmed_at,
    },
    {
      key: 'joined_hub',
      label: <FormattedMessage id="admin.userDetailMilestoneJoinedHub" defaultMessage="Joined a hub" description="Milestone label on the platform-admin user detail page for the user’s first hub membership being approved" />,
      at: milestones.joined_hub_at,
    },
    {
      key: 'asked_chatbot',
      label: <FormattedMessage id="admin.userDetailMilestoneAskedChatbot" defaultMessage="Asked the chatbot" description="Milestone label on the platform-admin user detail page for the user’s first message to the chatbot" />,
      at: milestones.asked_chatbot_at,
    },
  ];

  return (
    <MilestoneProgress
      milestones={steps}
      notYetLabel={
        <FormattedMessage
          id="admin.userDetailMilestoneNotYet"
          defaultMessage="Not yet"
          description="Shown on the platform-admin user detail page for a milestone the user hasn’t reached yet"
        />
      }
      elapsedLabel={days => days === 0 ? (
        <FormattedMessage
          id="admin.userDetailMilestoneSameDay"
          defaultMessage="Same day"
          description="Shown on the platform-admin user detail page when a milestone was reached on the same day as the first one, the invitation or the account being created"
        />
      ) : invited ? (
        <FormattedMessage
          id="admin.userDetailMilestoneDaysAfterInvitation"
          defaultMessage="{days, plural, one {# day after the invitation} other {# days after the invitation}}"
          description="Elapsed time between the user’s first invitation and a later milestone on the platform-admin user detail page"
          values={{ days }}
        />
      ) : (
        <FormattedMessage
          id="admin.userDetailMilestoneDaysAfterAccountCreated"
          defaultMessage="{days, plural, one {# day after the account was created} other {# days after the account was created}}"
          description="Elapsed time between the user’s account being created and a later milestone on the platform-admin user detail page"
          values={{ days }}
        />
      )}
    />
  );
};

export default UserMilestoneProgress;
