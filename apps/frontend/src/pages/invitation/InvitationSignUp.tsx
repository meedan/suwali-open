import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { User } from '@customTypes/user';

import type { FormValidationRules } from '@helpers/forms';
import { validateField, validateForm, validatePassword, validatePasswordStrength } from '@helpers/forms';

import { login, signup } from '@services/AuthService';

import Button from '@ui-components/input/Button';
import Checkbox from '@ui-components/input/Checkbox';
import TextInput from '@ui-components/input/TextInput';
import FormErrorSummary from '@ui-components/layout/FormErrorSummary';
import PasswordStrength from '@ui-components/layout/PasswordStrength';

import styles from '@pages/Login.module.css';
import SignupConfirmationModal from '@pages/SignupConfirmationModal';

const messages = defineMessages({
  passwordRequired: {
    id: 'global.passwordIsRequired',
    defaultMessage: 'Password is required',
    description: 'Error message when the password is blank'
  },
  passwordPlaceholder: {
    id: 'global.passwordPlaceholder',
    defaultMessage: 'Create a strong password',
    description: 'Placeholder for password field'
  },
  passwordStrength: {
    id: 'global.passwordStrength',
    defaultMessage: 'Your password must contain 8 or more characters with a mix of letters, numbers, and symbols.',
    description: 'Instructions to the user for the requirements of the password they are creating'
  },
  unexpectedError: {
    id: 'global.unexpectedError',
    defaultMessage: 'An unexpected error occurred. Please try again.',
    description: 'Generic error message for unexpected errors'
  },
});

type InvitationSignUpProps = {
  email: string;
  token: string;
  onJoined: (user: User) => void;
};

// Creates the invited account, which the invitation confirms and adds to the hub, then signs in to it
const InvitationSignUp = ({ email, token, onJoined }: InvitationSignUpProps) => {
  const intl = useIntl();
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [strength, setStrength] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [termsOpen, setTermsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const validationRules = [
    {
      id: 'invitationSignUpPassword',
      value: password,
      setter: setPasswordError,
      validator: validatePassword,
      errorMessage: intl.formatMessage(messages.passwordStrength),
      requiredMessage: intl.formatMessage(messages.passwordRequired),
    },
  ] as FormValidationRules;

  const handlePassword = (newValue: string) => {
    setPassword(newValue);
    setStrength(validatePasswordStrength(newValue));
  };

  const handleSubmit = () => {
    if (submitting) return;
    const formErrors = validateForm(validationRules);
    setErrors(formErrors);
    if (formErrors.length === 0) setTermsOpen(true);
  };

  const handleAcceptedTerms = async () => {
    if (submitting) return;
    setTermsOpen(false);
    setSubmitting(true);
    try {
      await signup(email, password, token);
      const { user } = await login(email, password);
      if (!user) throw new Error(intl.formatMessage(messages.unexpectedError));
      onJoined(user);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : intl.formatMessage(messages.unexpectedError)]);
      setSubmitting(false);
    }
  };

  return (
    <>
      <SignupConfirmationModal
        open={termsOpen}
        onCancel={() => setTermsOpen(false)}
        onConfirm={handleAcceptedTerms}
      />
      <TextInput
        autoComplete="username"
        id="invitationSignUpEmail"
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
        autoComplete="new-password"
        id="invitationSignUpPassword"
        error={passwordError}
        label={
          <FormattedMessage
            id="global.signuppassword"
            defaultMessage="Create your password"
            description="Text input label for password field"
          />
        }
        placeholder={intl.formatMessage(messages.passwordPlaceholder)}
        required
        type={showPassword ? 'text' : 'password'}
        size="large"
        value={password}
        onBlur={e => validateField(validationRules, e.target.id)}
        onChange={e => handlePassword(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') handleSubmit();
        }}
      />
      <Checkbox
        id="invitationSignUpShowPassword"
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
      <PasswordStrength strength={strength} />
      <FormErrorSummary errors={errors} />
      <div className={styles.buttonWrapper}>
        <Button
          disabled={submitting}
          label={
            <FormattedMessage
              id="acceptInvitation.createAccountAndJoin"
              defaultMessage="Create account and join"
              description="Button that creates an account for the invited email address and joins the hub it was invited to"
            />
          }
          size="large"
          onClick={handleSubmit}
        />
      </div>
    </>
  );
};

export default InvitationSignUp;
