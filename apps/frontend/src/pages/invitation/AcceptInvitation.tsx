import clsx from 'clsx';
import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';

import type { User } from '@customTypes/user';

import { hubPath } from '@helpers/hubPath';

import { logout } from '@services/AuthService';
import { acceptInvitation, lookupInvitation } from '@services/InvitationsService';

import { HttpError } from '@root/NetworkLayer';
import { useSession } from '@root/SessionContext';

import usePageTitle from '@hooks/usePageTitle';

import Button from '@ui-components/input/Button';
import Avatar from '@ui-components/layout/Avatar';
import FormErrorSummary from '@ui-components/layout/FormErrorSummary';
import Icon from '@ui-components/layout/Icon';
import { PanelLoading } from '@ui-components/layout/LoadingIndicator';

import layoutStyles from '@layouts/InterstitialLayout.module.css';

import loginStyles from '@pages/Login.module.css';

import styles from './AcceptInvitation.module.css';
import InvitationSignIn from './InvitationSignIn';
import InvitationSignUp from './InvitationSignUp';

const messages = defineMessages({
  unexpectedError: {
    id: 'global.unexpectedError',
    defaultMessage: 'An unexpected error occurred. Please try again.',
    description: 'Generic error message for unexpected errors'
  },
});

const AcceptInvitation = () => {
  const intl = useIntl();
  const navigate = useNavigate();
  const session = useSession();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [accepting, setAccepting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  usePageTitle(
    <FormattedMessage
      id="acceptInvitation.pageTitle"
      defaultMessage="Join an organization"
      description="Browser page title for the page where someone accepts an invitation to join an organization"
    />
  );

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['/invitations/lookup', token],
    queryFn: () => lookupInvitation(token),
    enabled: token !== '',
    retry: false,
  });

  if (isLoading) return <PanelLoading />;

  // Only a 404 means the invitation is gone; any other failure may pass, so it offers to try again
  if (isError && !(error instanceof HttpError && error.status === 404)) {
    return (
      <div className={styles.acceptInvitation}>
        <hgroup>
          <Icon id="error" className={layoutStyles.interstitialIcon} aria-hidden />
          <FormattedMessage
            id="acceptInvitation.loadErrorTitle"
            defaultMessage="We couldn’t load this invitation"
            description="Heading shown when looking up an invitation fails for a reason other than it being unknown, expired or used"
            tagName="h1"
          />
          <FormattedMessage
            id="global.somethingWentWrong"
            defaultMessage="Something went wrong. Please try again."
            description="Error toast message shown when the request fails"
            tagName="p"
          />
        </hgroup>
        <div className={clsx(styles.form, loginStyles.loginForm)}>
          <div className={loginStyles.buttonWrapper}>
            <Button
              label={
                <FormattedMessage
                  id="global.retry"
                  defaultMessage="Retry"
                  description="Reusable label for retry action"
                />
              }
              size="large"
              disabled={isFetching}
              onClick={() => refetch()}
            />
          </div>
        </div>
      </div>
    );
  }

  // After a failed refetch the query keeps its last data, which no longer says the invitation can be used
  const invitation = isError ? undefined : data;

  if (!invitation) {
    return (
      <div className={styles.acceptInvitation}>
        <hgroup>
          <Icon id="error" className={layoutStyles.interstitialIcon} aria-hidden />
          <FormattedMessage
            id="acceptInvitation.invalidTitle"
            defaultMessage="This invitation can’t be used"
            description="Heading shown when an invitation link is unknown, has expired, or was already used"
            tagName="h1"
          />
          <FormattedMessage
            id="acceptInvitation.invalidDescription"
            defaultMessage="It may have expired or already been used. Ask an admin of the organization to send you a new invitation."
            description="Explains why an invitation link doesn’t work and what to do about it"
            tagName="p"
          />
        </hgroup>
        <div className={clsx(styles.form, loginStyles.loginForm)}>
          <div className={loginStyles.buttonWrapper}>
            {/* A Button, as on the confirmation page: the card's link color would override a ButtonLink's label */}
            <Button
              label={
                <FormattedMessage
                  id="acceptInvitation.goToSuwali"
                  defaultMessage="Go to Suwali"
                  description="Link from an unusable invitation to the Suwali home page"
                />
              }
              size="large"
              onClick={() => navigate('/')}
            />
          </div>
        </div>
      </div>
    );
  }

  const joinHub = (user: User) => {
    session.setUser(user);
    navigate(hubPath('/dashboard', invitation.hub.id));
  };

  const errorMessage = (error: unknown) => (
    error instanceof Error ? error.message : intl.formatMessage(messages.unexpectedError)
  );

  const handleAccept = async () => {
    if (accepting) return;
    setErrors([]);
    setAccepting(true);
    try {
      const { user } = await acceptInvitation(token);
      joinHub(user);
    } catch (error) {
      setErrors([errorMessage(error)]);
      setAccepting(false);
    }
  };

  // A full reload after signing out shows this page again, signed out, with the token still in the URL
  const handleSignOut = () => {
    logout().finally(() => window.location.reload());
  };

  const signedInEmail = session.user?.email ?? '';
  const isInvitedAccount = signedInEmail.toLowerCase() === invitation.email.toLowerCase();

  return (
    <div className={styles.acceptInvitation}>
      <hgroup>
        {/* Only a picture the hub's admins uploaded; a lone initial adds nothing beside the hub's name */}
        {invitation.hub.profile_picture_url && (
          <Avatar
            className={styles.hubAvatar}
            kind="hub"
            size="large"
            stroke
            picture={invitation.hub.profile_picture_url}
            name={invitation.hub.name}
          />
        )}
        <FormattedMessage
          id="acceptInvitation.title"
          defaultMessage="Join {hubName} on Suwali"
          description="Heading of the page where someone accepts an invitation to join a hub"
          tagName="h1"
          values={{ hubName: invitation.hub.name }}
        />
        {invitation.invited_by_name && invitation.invited_by_email ? (
          <FormattedMessage
            id="acceptInvitation.invitedBy"
            defaultMessage="{role, select, admin {<strong>{inviterName}</strong> ({inviterEmail}) invited you to join as an admin.} other {<strong>{inviterName}</strong> ({inviterEmail}) invited you to join as an editor.}}"
            description="Says who sent an invitation to join a hub, by name and email address, and the role the person invited will have"
            tagName="p"
            values={{
              inviterName: invitation.invited_by_name,
              inviterEmail: <span key="email" dir="ltr">{invitation.invited_by_email}</span>,
              role: invitation.role,
              strong: chunks => <strong key="strong">{chunks}</strong>,
            }}
          />
        ) : invitation.invited_by_email ? (
          <FormattedMessage
            id="acceptInvitation.invitedByEmail"
            defaultMessage="{role, select, admin {<strong>{inviterEmail}</strong> invited you to join as an admin.} other {<strong>{inviterEmail}</strong> invited you to join as an editor.}}"
            description="Says who sent an invitation to join a hub, by email address because they have no name, and the role the person invited will have"
            tagName="p"
            values={{
              inviterEmail: <span key="email" dir="ltr">{invitation.invited_by_email}</span>,
              role: invitation.role,
              strong: chunks => <strong key="strong">{chunks}</strong>,
            }}
          />
        ) : (
          <FormattedMessage
            id="acceptInvitation.invited"
            defaultMessage="{role, select, admin {You’ve been invited to join as an admin.} other {You’ve been invited to join as an editor.}}"
            description="Says the role someone will have when they accept an invitation whose sender is no longer known"
            tagName="p"
            values={{ role: invitation.role }}
          />
        )}
      </hgroup>
      <div className={clsx(styles.form, loginStyles.loginForm)}>
        {session.isLoggedIn() && isInvitedAccount && (
          <>
            <FormErrorSummary errors={errors} />
            <div className={loginStyles.buttonWrapper}>
              <Button
                disabled={accepting}
                label={
                  <FormattedMessage
                    id="acceptInvitation.accept"
                    defaultMessage="Accept invitation"
                    description="Button that accepts an invitation to join a hub"
                  />
                }
                size="large"
                onClick={handleAccept}
              />
            </div>
          </>
        )}
        {session.isLoggedIn() && !isInvitedAccount && (
          <>
            <FormattedMessage
              id="acceptInvitation.otherAccount"
              defaultMessage="This invitation is for {invitedEmail}, but you’re signed in as {signedInEmail}. Sign out to continue with the invited email address."
              description="Shown when someone opens an invitation while signed in to a different account than the one invited"
              tagName="p"
              values={{
                invitedEmail: <strong key="invitedEmail">{invitation.email}</strong>,
                signedInEmail: <strong key="signedInEmail">{signedInEmail}</strong>,
              }}
            />
            <div className={loginStyles.buttonWrapper}>
              <Button
                label={
                  <FormattedMessage
                    id="global.accountlogoutButton"
                    defaultMessage="Sign out"
                    description="Button label that allows the user to log out of the system"
                  />
                }
                size="large"
                onClick={handleSignOut}
              />
            </div>
          </>
        )}
        {!session.isLoggedIn() && invitation.account_exists && (
          <InvitationSignIn email={invitation.email} token={token} onJoined={joinHub} />
        )}
        {!session.isLoggedIn() && !invitation.account_exists && (
          <InvitationSignUp email={invitation.email} token={token} onJoined={joinHub} />
        )}
      </div>
    </div>
  );
};

export default AcceptInvitation;
