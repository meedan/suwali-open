import { FormattedMessage } from 'react-intl';

import type { User } from '@customTypes/user';

import Button from '@ui-components/input/Button';
import { Modal } from '@ui-components/layout/Modal';

type ConfirmDeleteMembershipModalProps = {
  open: boolean;
  user: User | null;
  // A request was never approved, so its person has no access to lose
  approved: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

const ConfirmDeleteMembershipModal = ({
  open,
  user,
  approved,
  onCancel,
  onConfirm,
}: ConfirmDeleteMembershipModalProps) => (
  <Modal
    alert
    title={approved ? (
      <FormattedMessage
        id="global.confirmDeleteMembershipModaltitle"
        defaultMessage="Remove member?"
        description="Confirmation dialog title before removing someone, an editor or an admin, from the hub."
      />
    ) : (
      <FormattedMessage
        id="global.confirmDeleteMembershipModalRequestTitle"
        defaultMessage="Remove request?"
        description="Confirmation dialog title before removing someone’s pending request to join the hub"
      />
    )}
    titleContext={<strong>{user?.name ? user?.name : user?.email}</strong>}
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
          label={approved ? (
            <FormattedMessage
              id="global.confirmDeleteMembershipModalconfirm"
              defaultMessage="Remove member"
              description="Confirmation dialog submit button label before removing someone, an editor or an admin, from the hub."
            />
          ) : (
            <FormattedMessage
              id="global.confirmDeleteMembershipModalRequestConfirm"
              defaultMessage="Remove request"
              description="Confirmation dialog submit button label before removing someone’s pending request to join the hub"
            />
          )}
          size="small"
          onClick={onConfirm}
        />
      </>
    }
    body={
      <>
        {approved ? (
          <FormattedMessage
            id="global.confirmDeleteMembershipModalwarningMessage"
            defaultMessage="<strong>{name}</strong> will be removed from this organization and lose access to it."
            description="Confirmation dialog message before removing someone, an editor or an admin, from the organization."
            tagName="p"
            values={{
              name: user?.name ? user?.name : user?.email,
              strong: msg => (<strong key="strong">{msg}</strong>),
            }}
          />
        ) : (
          <FormattedMessage
            id="global.confirmDeleteMembershipModalRequestWarning"
            defaultMessage="The request from <strong>{name}</strong> to join this organization will be removed."
            description="Confirmation dialog message before removing someone’s pending request to join the organization"
            tagName="p"
            values={{
              name: user?.name ? user?.name : user?.email,
              strong: msg => (<strong key="strong">{msg}</strong>),
            }}
          />
        )}
        <FormattedMessage
          id="global.areYouSure"
          defaultMessage="Are you sure?"
          description="Generic confirmation message."
          tagName="p"
        />
      </>
    }
  />
);

export default ConfirmDeleteMembershipModal;
