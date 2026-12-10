import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { User } from '@customTypes/user';

import { login } from '@services/AuthService';
import { acceptInvitation } from '@services/InvitationsService';

import { useSession } from '@root/SessionContext';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import Checkbox from '@ui-components/input/Checkbox';
import TextInput from '@ui-components/input/TextInput';
import FormErrorSummary from '@ui-components/layout/FormErrorSummary';

import styles from '@pages/Login.module.css';

const messages = defineMessages({
  passwordRequired: {
    id: 'global.passwordIsRequired',
    defaultMessage: 'Password is required',
    description: 'Error message when the password is blank'
  },
  passwordPlaceholder: {
    id: 'login.passwordPlaceholder',
    defaultMessage: 'Your password',
    description: 'Placeholder for password field'
  },
  unexpectedError: {
    id: 'global.unexpectedError',
    defaultMessage: 'An unexpected error occurred. Please try again.',
    description: 'Generic error message for unexpected errors'
  },
});

type InvitationSignInProps = {
  email: string;
  token: string;
  onJoined: (user: User) => void;
};

// Signs in to the invited account, which already exists, and accepts the invitation in one step
const InvitationSignIn = ({ email, token, onJoined }: InvitationSignInProps) => {
  const intl = useIntl();
  const session = useSession();
  const { toast } = useToast();
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const errorMessage = (error: unknown) => (
    error instanceof Error ? error.message : intl.formatMessage(messages.unexpectedError)
  );

  const handleSubmit = async () => {
    if (submitting) return;
    setErrors([]);
    if (password === '') {
      setPasswordError(intl.formatMessage(messages.passwordRequired));
      return;
    }
    setPasswordError('');
    setSubmitting(true);

    let signedInUser: User | undefined;
    try {
      signedInUser = (await login(email, password)).user;
    } catch (error) {
      setErrors([errorMessage(error)]);
      setSubmitting(false);
      return;
    }
    if (!signedInUser) {
      setErrors([intl.formatMessage(messages.unexpectedError)]);
      setSubmitting(false);
      return;
    }

    try {
      const { user } = await acceptInvitation(token);
      onJoined(user);
    } catch (error) {
      // Signed in all the same: the page then offers to accept again, and says why it failed
      session.setUser(signedInUser);
      toast('error', errorMessage(error));
    }
  };

  return (
    <>
      <TextInput
        autoComplete="username"
        id="invitationSignInEmail"
        label={
          <FormattedMessage
            id="global.emailAddressInputLabel"
            defaultMessage="Email address"
            description="Text input label for email address field"
          />
        }
        type="email"
        size="large"
        value={email}
        disabled
      />
      <TextInput
        autoComplete="current-password"
        id="invitationSignInPassword"
        error={passwordError}
        label={
          <FormattedMessage
            id="global.loginpassword"
            defaultMessage="Password"
            description="Text input label for password field"
          />
        }
        placeholder={intl.formatMessage(messages.passwordPlaceholder)}
        required
        type={showPassword ? 'text' : 'password'}
        size="large"
        value={password}
        onChange={e => setPassword(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') handleSubmit();
        }}
      />
      <Checkbox
        id="invitationSignInShowPassword"
        label={
          <FormattedMessage
            id="global.showPassword"
            defaultMessage="Show password"
            description="Checkbox label to toggle the visibility of a password field"
          />
        }
        value="showPassword"
        checked={showPassword}
        onChange={() => setShowPassword(!showPassword)}
      />
      <FormErrorSummary errors={errors} />
      <div className={styles.buttonWrapper}>
        <Button
          disabled={submitting}
          label={
            <FormattedMessage
              id="acceptInvitation.signInAndJoin"
              defaultMessage="Sign in and join"
              description="Button that signs in to an existing account and accepts an invitation to join a hub"
            />
          }
          size="large"
          onClick={handleSubmit}
        />
      </div>
    </>
  );
};

export default InvitationSignIn;
