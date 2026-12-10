import clsx from 'clsx';
import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useQueryClient } from '@tanstack/react-query';

import type { HubMembership } from '@customTypes/hub-membership';

import { approveMembership, removeEditor, updateMembershipRole } from '@services/HubService';

import { useSession } from '@root/SessionContext';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import { Select, SelectItem } from '@ui-components/input/SelectInput';
import Icon from '@ui-components/layout/Icon';

import { Can } from '@components/Can';

import ConfirmDeleteMembershipModal from './ConfirmDeleteMembershipModal';
import styles from './TeamList.module.css';
import TeamListItem from './TeamListItem';

const messages = defineMessages({
  removeEditorSuccess: {
    id: 'global.editorsremoveSuccess',
    defaultMessage: 'Member removed',
    description: 'Message shown in a toast when someone, an editor or an admin, has been removed from the hub',
  },
  removeEditorError: {
    id: 'global.editorsremoveError',
    defaultMessage: 'We couldn’t remove the member. Please try again.',
    description: 'Message shown in a toast when removing someone, an editor or an admin, from the hub fails',
  },
  updateRoleSuccess: {
    id: 'global.editorsroleUpdateSuccess',
    defaultMessage: 'Role updated successfully.',
    description: 'Message shown in a toast when a role is updated successfully',
  },
  updateRoleError: {
    id: 'global.editorsroleUpdateError',
    defaultMessage: 'There was an error updating the role. Please try again.',
    description: 'Message shown in a toast when there is an error updating a role',
  },
  approveMembershipSuccess: {
    id: 'team.approveMembershipSuccess',
    defaultMessage: 'Membership approved successfully.',
    description: 'Message shown in a toast when a membership is approved successfully',
  },
  approveMembershipError: {
    id: 'team.approveMembershipError',
    defaultMessage: 'There was an error approving the membership. Please try again.',
    description: 'Message shown in a toast when there is an error approving a membership',
  },
});

type MembershipListProps = {
  memberships: HubMembership[];
};

// Members, and requests to join waiting for an admin's approval, which take Approve instead of a role
const MembershipList = ({ memberships }: MembershipListProps) => {
  const intl = useIntl();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const session = useSession();
  const hubId = session.currentHubId();
  const userId = session.user?.id;
  const [membershipToDelete, setMembershipToDelete] = useState<HubMembership | null>(null);

  // The hub holds the count of requests waiting for approval that the settings dialog announces
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [`/hubs/${hubId}/memberships`] });
    queryClient.invalidateQueries({ queryKey: [`/hubs/${hubId}`] });
  };

  const handleApprove = async (membershipId: number) => {
    try {
      await approveMembership(hubId!, membershipId);
      toast('success', intl.formatMessage(messages.approveMembershipSuccess));
      refresh();
    } catch {
      toast('error', intl.formatMessage(messages.approveMembershipError));
    }
  };

  const handleRoleChange = async (membershipId: number, newRole: HubMembership['role']) => {
    try {
      await updateMembershipRole(hubId!, membershipId, newRole);
      toast('success', intl.formatMessage(messages.updateRoleSuccess));
      refresh();
    } catch {
      toast('error', intl.formatMessage(messages.updateRoleError));
    }
  };

  const handleRemove = async (membershipId: number) => {
    try {
      await removeEditor(hubId!, membershipId);
      toast('success', intl.formatMessage(messages.removeEditorSuccess));
      refresh();
    } catch {
      toast('error', intl.formatMessage(messages.removeEditorError));
    }
  };

  return (
    <>
      <ul className={styles.list}>
        {memberships.map(membership => {
          const { id: membershipId, user, role, approved } = membership;
          return (
            <TeamListItem
              key={membershipId}
              name={user.name ?? ''}
              email={user.email}
              picture={user.profile_picture_url}
              details={
                <>
                  {user.name?.trim() && (
                    <FormattedMessage
                      id="team.memberEmail"
                      defaultMessage="<strong>Email:</strong> {email}"
                      description="A hub member’s email address in Team settings, shown under their name; {email} is the address"
                      tagName="small"
                      values={{
                        email: user.email,
                        strong: chunks => <strong key="strong">{chunks}</strong>,
                      }}
                    />
                  )}
                  <MembershipStatus confirmed={user.confirmed} approved={approved} />
                </>
              }
              actions={
                <>
                  {userId !== user.id && (
                    <Can action="REMOVE_EDITOR">
                      <Button
                        label={
                          <FormattedMessage
                            id="global.remove"
                            defaultMessage="Remove"
                            description="Reusable label for remove action"
                          />
                        }
                        size="small"
                        themeMode
                        onClick={() => setMembershipToDelete(membership)}
                      />
                    </Can>
                  )}
                  {approved ? (
                    <Can action="MANAGE_ADMINS" mode="disable">
                      <Select
                        disabled={userId === user.id}
                        className={styles.roleSelect}
                        size="small"
                        value={role}
                        onValueChange={newRole => handleRoleChange(membershipId, newRole as HubMembership['role'])}
                      >
                        <SelectItem value="editor">
                          <FormattedMessage id="global.editor" defaultMessage="Editor" description="Label for editor role" />
                        </SelectItem>
                        <SelectItem value="admin">
                          <FormattedMessage id="global.admin" defaultMessage="Admin" description="Label for admin role" />
                        </SelectItem>
                      </Select>
                    </Can>
                  ) : (
                    <Can action="APPROVE_MEMBERSHIP" mode="disable">
                      <Button
                        label={
                          <FormattedMessage
                            id="team.approve"
                            defaultMessage="Approve account"
                            description="Button label to approve membership"
                          />
                        }
                        size="small"
                        variant="filled"
                        onClick={() => handleApprove(membershipId)}
                      />
                    </Can>
                  )}
                </>
              }
            />
          );
        })}
      </ul>
      <ConfirmDeleteMembershipModal
        open={Boolean(membershipToDelete)}
        user={membershipToDelete?.user ?? null}
        approved={membershipToDelete?.approved ?? true}
        onCancel={() => setMembershipToDelete(null)}
        onConfirm={() => {
          handleRemove(membershipToDelete!.id);
          setMembershipToDelete(null);
        }}
      />
    </>
  );
};

const MembershipStatus = ({ confirmed, approved }: { confirmed: boolean; approved: boolean }) => {
  if (!confirmed) {
    return (
      <small className={clsx(styles.status, styles.statusNeutral)}>
        <FormattedMessage
          id="global.awaitingEmailConfirmation"
          defaultMessage="{icon}<strong>Awaiting email confirmation</strong>"
          description="Label and icon showing that the email address for this user needs to be verified by the user"
          values={{
            strong: msg => <strong key="strong">{msg}</strong>,
            icon: <Icon key="icon" aria-hidden id="triangle_dashed" />
          }}
        />
      </small>
    );
  }

  if (!approved) {
    return (
      <small className={clsx(styles.status, styles.statusNeutral)}>
        <FormattedMessage
          id="global.awaitingAccountApproval"
          defaultMessage="{icon}<strong>Awaiting account approval</strong>"
          description="Label and icon showing that this membership must be approved by an admin"
          values={{
            strong: msg => <strong key="strong">{msg}</strong>,
            icon: <Icon key="icon" aria-hidden id="countdown" />
          }}
        />
      </small>
    );
  }

  return (
    <small className={clsx(styles.status, styles.statusPositive)}>
      <FormattedMessage
        id="global.confirmedAccount"
        defaultMessage="{icon}<strong>Confirmed account</strong>"
        description="Label and icon showing that and account has been verified by the user"
        values={{
          strong: msg => <strong key="strong">{msg}</strong>,
          icon: <Icon key="icon" aria-hidden id="check_seal_filled" />
        }}
      />
    </small>
  );
};

export default MembershipList;
