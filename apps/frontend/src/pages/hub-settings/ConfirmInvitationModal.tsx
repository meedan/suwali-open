import { FormattedMessage } from 'react-intl';

import Button from '@ui-components/input/Button';
import { Modal } from '@ui-components/layout/Modal';

type ConfirmInvitationModalProps = {
  action: 'remove' | 'resend';
  email: string;
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

const ConfirmInvitationModal = ({ action, email, open, onCancel, onConfirm }: ConfirmInvitationModalProps) => (
  <Modal
    alert
    title={action === 'remove' ? (
      <FormattedMessage
        id="confirmInvitationModal.removeTitle"
        defaultMessage="Remove invitation?"
        description="Confirmation dialog title before removing a pending invitation to join the hub"
      />
    ) : (
      <FormattedMessage
        id="confirmInvitationModal.resendTitle"
        defaultMessage="Send a new link?"
        description="Confirmation dialog title before emailing a pending invitation again with a new link"
      />
    )}
    titleContext={<strong>{email}</strong>}
    open={open}
    size="small"
    actions={
      <>
        <Button
          label={
            <FormattedMessage
              id="global.cancel"
              defaultMessage="Cancel"
              description="Reusable label for cancel buttons"
            />
          }
          size="small"
          themeMode
          variant="text"
          onClick={onCancel}
        />
        <Button
          label={action === 'remove' ? (
            <FormattedMessage
              id="confirmInvitationModal.remove"
              defaultMessage="Remove invitation"
              description="Confirmation dialog button that removes a pending invitation to join the hub"
            />
          ) : (
            <FormattedMessage
              id="teamInvitations.resend"
              defaultMessage="Send new link"
              description="Button that emails a pending invitation again with a new link; the previous link stops working"
            />
          )}
          size="small"
          onClick={onConfirm}
        />
      </>
    }
    body={action === 'remove' ? (
      <FormattedMessage
        id="confirmInvitationModal.removeMessage"
        defaultMessage="The link we emailed to <strong>{email}</strong> will stop working. You can invite them again later."
        description="Confirmation dialog message before removing a pending invitation to join the hub"
        tagName="p"
        values={{ email, strong: msg => <strong key="strong">{msg}</strong> }}
      />
    ) : (
      <FormattedMessage
        id="confirmInvitationModal.resendMessage"
        defaultMessage="We’ll email <strong>{email}</strong> a new link. The link they already have will stop working."
        description="Confirmation dialog message before emailing a pending invitation again with a new link, which replaces the one already sent"
        tagName="p"
        values={{ email, strong: msg => <strong key="strong">{msg}</strong> }}
      />
    )}
  />
);

export default ConfirmInvitationModal;
