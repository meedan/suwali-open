import clsx from 'clsx';
import { useState } from 'react';
import { defineMessages, FormattedDate, FormattedMessage, useIntl } from 'react-intl';
import { useQueryClient } from '@tanstack/react-query';

import type { HubInvitation } from '@customTypes/invitation';

import { removeHubInvitation, resendHubInvitation } from '@services/HubService';

import { useSession } from '@root/SessionContext';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import Icon from '@ui-components/layout/Icon';

import ConfirmInvitationModal from './ConfirmInvitationModal';
import styles from './TeamList.module.css';
import TeamListItem from './TeamListItem';

const messages = defineMessages({
  resendSuccess: {
    id: 'teamInvitations.resendSuccess',
    defaultMessage: 'New invitation link sent to {email}',
    description: 'Toast message when a pending invitation to join a hub has been emailed again with a new link, which replaces the previous one',
  },
  removeSuccess: {
    id: 'teamInvitations.removeSuccess',
    defaultMessage: 'Invitation removed',
    description: 'Toast message when a pending invitation to join a hub has been removed, so its link no longer works',
  },
  unexpectedError: {
    id: 'global.unexpectedError',
    defaultMessage: 'An unexpected error occurred. Please try again.',
    description: 'Generic error message for unexpected errors'
  },
});

type InvitationListProps = {
  invitations: HubInvitation[];
};

const InvitationList = ({ invitations }: InvitationListProps) => {
  const intl = useIntl();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const hubId = useSession().currentHubId();
  const [confirming, setConfirming] = useState<{ action: 'remove' | 'resend'; invitation: HubInvitation } | null>(null);
  const [resendingId, setResendingId] = useState<number | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: [`/hubs/${hubId}/invitations`] });

  // The server's message says what was wrong, such as the person having joined since
  const toastError = (error: unknown) => {
    toast('error', error instanceof Error ? error.message : intl.formatMessage(messages.unexpectedError));
  };

  const handleResend = async (invitationId: number) => {
    if (resendingId !== null) return;
    setResendingId(invitationId);
    try {
      const invitation = await resendHubInvitation(hubId!, invitationId);
      toast('success', intl.formatMessage(messages.resendSuccess, { email: invitation.email }));
      refresh();
    } catch (error) {
      toastError(error);
    } finally {
      setResendingId(null);
    }
  };

  const handleRemove = async (invitationId: number) => {
    try {
      await removeHubInvitation(hubId!, invitationId);
      toast('success', intl.formatMessage(messages.removeSuccess));
      refresh();
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <>
      <ul className={styles.list}>
        {invitations.map(invitation => (
          <TeamListItem
            key={invitation.id}
            name=""
            email={invitation.email}
            details={
              <>
                <FormattedMessage
                  id="teamInvitations.role"
                  defaultMessage="<strong>Role:</strong> {role}"
                  description="The role a pending invitation to join the hub gives; {role} is Admin or Editor"
                  tagName="small"
                  values={{
                    role: invitation.role === 'admin' ? (
                      <FormattedMessage key="role" id="global.admin" defaultMessage="Admin" description="Label for admin role" />
                    ) : (
                      <FormattedMessage key="role" id="global.editor" defaultMessage="Editor" description="Label for editor role" />
                    ),
                    strong: chunks => <strong key="strong">{chunks}</strong>,
                  }}
                />
                {invitation.expired ? (
                  <small className={clsx(styles.status, styles.statusNegative)}>
                    <Icon id="error" aria-hidden />
                    <FormattedMessage
                      id="teamInvitations.linkExpired"
                      defaultMessage="<strong>Link expired:</strong> {date}"
                      description="The date the link in a pending invitation stopped working, so it needs to be sent again; {date} is a date such as Dec 1, 2026"
                      values={{
                        date: <FormattedDate key="date" value={invitation.expires_at} dateStyle="medium" />,
                        strong: chunks => <strong key="strong">{chunks}</strong>,
                      }}
                    />
                  </small>
                ) : (
                  <FormattedMessage
                    id="teamInvitations.linkExpires"
                    defaultMessage="<strong>Link expires:</strong> {date}"
                    description="The date the link in a pending invitation stops working; {date} is a date such as Dec 1, 2026"
                    tagName="small"
                    values={{
                      date: <FormattedDate key="date" value={invitation.expires_at} dateStyle="medium" />,
                      strong: chunks => <strong key="strong">{chunks}</strong>,
                    }}
                  />
                )}
              </>
            }
            actions={
              <>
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
                  onClick={() => setConfirming({ action: 'remove', invitation })}
                />
                <Button
                  label={
                    <FormattedMessage
                      id="teamInvitations.resend"
                      defaultMessage="Send new link"
                      description="Button that emails a pending invitation again with a new link; the previous link stops working"
                    />
                  }
                  size="small"
                  variant={invitation.expired ? 'filled' : 'text'}
                  themeMode={!invitation.expired}
                  disabled={resendingId === invitation.id}
                  onClick={() => (invitation.expired ? handleResend(invitation.id) : setConfirming({ action: 'resend', invitation }))}
                />
              </>
            }
          />
        ))}
      </ul>
      {confirming && (
        <ConfirmInvitationModal
          action={confirming.action}
          email={confirming.invitation.email}
          open
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const { action, invitation } = confirming;
            setConfirming(null);
            if (action === 'remove') handleRemove(invitation.id);
            else handleResend(invitation.id);
          }}
        />
      )}
    </>
  );
};

export default InvitationList;
