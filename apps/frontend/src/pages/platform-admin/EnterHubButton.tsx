import { FormattedMessage } from 'react-intl';
import { useNavigate } from 'react-router';

import { hubPath } from '@helpers/hubPath';

import { useSession } from '@root/SessionContext';

import Button from '@ui-components/input/Button';

interface EnterHubButtonProps {
  hubId: number;
}

const EnterHubButton = ({ hubId }: EnterHubButtonProps) => {
  const session = useSession();
  const navigate = useNavigate();

  return (
    <Button
      label={
        <FormattedMessage
          id="admin.enterHub"
          defaultMessage="Enter hub"
          description="Button label to enter a hub as a super-admin"
        />
      }
      size="small"
      onClick={async () => {
        await session.setCurrentHubId(hubId);
        navigate(hubPath('/dashboard', hubId));
      }}
    />
  );
};

export default EnterHubButton;
