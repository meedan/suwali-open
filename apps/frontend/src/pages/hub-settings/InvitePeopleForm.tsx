import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useQueryClient } from '@tanstack/react-query';

import type { HubMembership } from '@customTypes/hub-membership';

import { inviteToHub } from '@services/HubService';

import { useSession } from '@root/SessionContext';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import { Select, SelectItem } from '@ui-components/input/SelectInput';
import TextInput from '@ui-components/input/TextInput';
import HintBox from '@ui-components/layout/HintBox';

import styles from './InvitePeopleForm.module.css';

const messages = defineMessages({
  emailLabel: {
    id: 'global.emailAddressInputLabel',
    defaultMessage: 'Email address',
    description: 'Text input label for email address field',
  },
  emailPlaceholder: {
    id: 'teamInvitations.emailPlaceholder',
    defaultMessage: 'name@organization.org',
    description: 'Placeholder for the email address of someone being invited to join a hub',
  },
  roleLabel: {
    id: 'teamInvitations.roleLabel',
    defaultMessage: 'Role',
    description: 'Accessible label of the field that chooses the role of someone being invited to join a hub',
  },
  inviteSuccess: {
    id: 'teamInvitations.inviteSuccess',
    defaultMessage: 'Invitation sent to {email}',
    description: 'Toast message when an invitation to join a hub has been emailed',
  },
  unexpectedError: {
    id: 'global.unexpectedError',
    defaultMessage: 'An unexpected error occurred. Please try again.',
    description: 'Generic error message for unexpected errors'
  },
});

const InvitePeopleForm = () => {
  const intl = useIntl();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const hubId = useSession().currentHubId();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<HubMembership['role']>('editor');
  const [sending, setSending] = useState(false);

  const handleInvite = async () => {
    if (email.trim() === '' || sending) return;
    setSending(true);
    try {
      const invitation = await inviteToHub(hubId!, email.trim(), role);
      toast('success', intl.formatMessage(messages.inviteSuccess, { email: invitation.email }));
      setEmail('');
      queryClient.invalidateQueries({ queryKey: [`/hubs/${hubId}/invitations`] });
    } catch (error) {
      // The server's message says what was wrong, such as the person already being a member
      toast('error', error instanceof Error ? error.message : intl.formatMessage(messages.unexpectedError));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={styles.invitePeople}>
      <HintBox
        iconId="envelope"
        size="large"
        type="info"
        title={
          <FormattedMessage
            id="teamInvitations.title"
            defaultMessage="Invite people"
            description="Heading of the Team settings section where admins invite people to join the hub by email"
            tagName="h3"
          />
        }
        body={
          <div className={styles.inviteForm}>
            <TextInput
              className={styles.emailInput}
              id="invitationEmail"
              helpContent={
                <FormattedMessage
                  id="teamInvitations.emailHelp"
                  defaultMessage="We’ll email them a link that only this address can use."
                  description="Help text under the email address of someone being invited to join a hub; only that email address can accept the invitation"
                />
              }
              placeholder={intl.formatMessage(messages.emailPlaceholder)}
              inputProps={{ 'aria-label': intl.formatMessage(messages.emailLabel) }}
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleInvite();
              }}
            />
            <div className={styles.inviteActions}>
              <Select
                aria-label={intl.formatMessage(messages.roleLabel)}
                value={role}
                onValueChange={newRole => setRole(newRole as HubMembership['role'])}
              >
                <SelectItem value="editor">
                  <FormattedMessage id="global.editor" defaultMessage="Editor" description="Label for editor role" />
                </SelectItem>
                <SelectItem value="admin">
                  <FormattedMessage id="global.admin" defaultMessage="Admin" description="Label for admin role" />
                </SelectItem>
              </Select>
              <Button
                disabled={sending || email.trim() === ''}
                label={
                  <FormattedMessage
                    id="teamInvitations.send"
                    defaultMessage="Send invitation"
                    description="Button that emails an invitation to join the hub"
                  />
                }
                size="small"
                onClick={handleInvite}
              />
            </div>
          </div>
        }
      />
    </section>
  );
};

export default InvitePeopleForm;
