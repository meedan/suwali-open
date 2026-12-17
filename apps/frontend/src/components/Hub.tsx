import clsx from 'clsx';
import { VisuallyHidden } from 'radix-ui';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { NavLink, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query';

import type { Hub as HubType } from '@customTypes/hub';

import { hubPath as hubPathFor } from '@helpers/hubPath';
import { getPlanMessageDescriptor } from '@helpers/plan';

import { fetchHub } from '@services/HubService';

import { useSession } from '@root/SessionContext';

import { useHubPath } from '@hooks/useHubPath';

import Button from '@ui-components/input/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@ui-components/input/DropdownMenu';
import Avatar from '@ui-components/layout/Avatar';
import Icon from '@ui-components/layout/Icon';
import Tooltip from '@ui-components/layout/Tooltip';

import styles from './Hub.module.css';

type HubProps = {
  avatar?: boolean;
  className?: string;
  name?: boolean;
  /** Opens the person's other hubs in a dropdown menu */
  switchable?: boolean;
  /** Instead of a dropdown, toggles a HubList the caller renders */
  hubListOpen?: boolean;
  onToggleHubList?: () => void;
};

const loadingErrorState = <div className={styles.hubAvatarLoading}><VisuallyHidden.Root asChild><FormattedMessage id="global.loadingMessageloading" defaultMessage="Loading…" description="Loading message indicator that a section of the app is still loading" tagName="span" /></VisuallyHidden.Root></div>;

const messages = defineMessages({
  switchOrganization: {
    id: 'hub.switchOrganization',
    defaultMessage: 'Switch organization',
    description: 'Accessible name of the current organization’s avatar when it shows the other organizations the person belongs to',
  },
});

const useHubSwitch = () => {
  const session = useSession();
  const navigate = useNavigate();
  const currentHubId = session.currentHubId();

  const goToHub = async (id: number) => {
    if (id !== currentHubId) await session.setCurrentHubId(id);
    navigate(hubPathFor('/dashboard', id));
  };

  return { hubs: session.user?.hubs ?? [], currentHubId, goToHub };
};

type HubOptionProps = {
  hub: HubType;
  current: boolean;
} & React.ComponentProps<typeof Button>;

const HubOption = ({ hub, current, ...props }: HubOptionProps) => (
  <Button
    active={current}
    aria-current={current ? 'true' : undefined}
    iconLeft={<span aria-hidden><Avatar kind="hub" size="xsmall" stroke hideTitle picture={hub.profile_picture_url} name={hub.name} /></span>}
    iconRight={current ? <Icon id="check" aria-hidden /> : undefined}
    label={hub.name}
    size="medium"
    themeMode
    variant="menu"
    {...props}
  />
);

export const HubList = ({ className }: { className?: string }) => {
  const { hubs, currentHubId, goToHub } = useHubSwitch();

  return (
    <ul className={clsx(className, styles.hubList)}>
      {hubs.map((h) => (
        <li key={h.id}>
          <HubOption hub={h} current={h.id === currentHubId} onClick={() => goToHub(h.id)} />
        </li>
      ))}
    </ul>
  );
};

const Hub = ({
  avatar,
  className,
  name,
  switchable,
  hubListOpen,
  onToggleHubList,
}: HubProps) => {
  const intl = useIntl();
  const { hubs: ownHubs, currentHubId: hubId, goToHub } = useHubSwitch();
  const hubPath = useHubPath();

  const { data, error, isPending } = useQuery({
    queryKey: [`/hubs/${hubId}`],
    queryFn: () => fetchHub(hubId!),
    enabled: Boolean(hubId),
  });

  if (isPending) return (avatar ? loadingErrorState : '…');
  if (error) return (avatar ? loadingErrorState : '…');

  const hub = data || {};

  const content = (
    <>
      { avatar && (
        <Avatar
          className={styles.hubAvatar}
          kind="hub"
          size="medium"
          stroke
          hideTitle
          picture={hub?.profile_picture_url}
          name={hub?.name}
        />
      )}
      { name && (
        <div className={styles.hubName}>
          <FormattedMessage {...getPlanMessageDescriptor(hub)} tagName="small" />
          <span title={hub?.name}>{hub?.name}</span>
        </div>
      )}
    </>
  );

  // A super-admin visiting a hub they don't belong to can switch to any of their own
  const canSwitch = (switchable || onToggleHubList) && ownHubs.some((h) => h.id !== hubId);

  if (!canSwitch) {
    return (
      <Tooltip
        content={
          <FormattedMessage
            id="global.dashboard"
            defaultMessage="Dashboard"
            description="Reusable label for Dashboard page or link title"
          />
        }
      >
        <NavLink className={clsx(className, styles.hub)} to={hubPath('/dashboard')}>
          {content}
        </NavLink>
      </Tooltip>
    );
  }

  if (onToggleHubList) {
    return (
      <button
        type="button"
        className={clsx(className, styles.hub)}
        aria-label={intl.formatMessage(messages.switchOrganization)}
        aria-expanded={Boolean(hubListOpen)}
        onClick={onToggleHubList}
      >
        {content}
        <Icon className={styles.chevron} id={hubListOpen ? 'chevron_up' : 'chevron_down'} aria-hidden />
      </button>
    );
  }

  return (
    <DropdownMenu>
      <Tooltip
        content={
          <FormattedMessage
            id="hub.switchOrganization"
            defaultMessage="Switch organization"
            description="Accessible name of the current organization’s avatar when it shows the other organizations the person belongs to"
          />
        }
      >
        <DropdownMenuTrigger>
          {/* A bare button, as Button's padding and background would frame the avatar */}
          <button type="button" className={clsx(className, styles.hub)} aria-label={intl.formatMessage(messages.switchOrganization)}>
            {content}
          </button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent>
        {ownHubs.map((h) => (
          <DropdownMenuItem key={h.id} asChild onSelect={() => goToHub(h.id)}>
            <HubOption hub={h} current={h.id === hubId} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default Hub;
