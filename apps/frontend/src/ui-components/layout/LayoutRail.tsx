import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useLocation } from 'react-router';

import { matchesHubPath } from '@helpers/hubPath';

import { useHubPath } from '@hooks/useHubPath';
import { useHubSettingsDialog } from '@hooks/useHubSettingsDialog';
import { useUpdates } from '@hooks/useUpdates';

import Button, { ButtonLink } from '@ui-components/input/Button';
import Icon from '@ui-components/layout/Icon';
import Tooltip from '@ui-components/layout/Tooltip.tsx';

import Hub from '@components/Hub';
import HubSettings from '@components/HubSettings';
import Me from '@components/Me';

import styles from './LayoutRail.module.css';

const messages = defineMessages({
  showHideMenu: {
    id: 'global.showHideMenu',
    defaultMessage: 'Show/Hide menu',
    description: 'Label for button to show or hide a menu',
  },
  updates: {
    id: 'global.suwaliUpdates',
    defaultMessage: 'Suwali updates',
    description: 'Navigation label for the product updates page',
  },
  updatesUnread: {
    id: 'layoutRail.updatesUnread',
    defaultMessage: 'Suwali updates, new updates available',
    description: 'Accessible name of the rail’s updates link when there are updates the person hasn’t read',
  },
  hubSettings: {
    id: 'global.hubSettings',
    defaultMessage: 'System settings',
    description: 'Title for main navigation to go to the settings page for this system',
  },
});

type LayoutRailProps = {
  leftDrawerOpen: boolean;
  onLeftDrawerToggle: () => void;
};

const LayoutRail = ({ leftDrawerOpen, onLeftDrawerToggle }: LayoutRailProps) => {
  const intl = useIntl();
  const { openHubSettings } = useHubSettingsDialog();
  const hubPath = useHubPath();
  const { pathname } = useLocation();
  const { unreadCount } = useUpdates();
  const onUpdates = matchesHubPath(pathname, '/updates');

  return (
    <header className={styles.rail}>
      <div className={styles.group}>
        <Hub avatar switchable />
        <Tooltip
          content={
            <FormattedMessage
              id="global.showHideMenu"
              defaultMessage="Show/Hide menu"
              description="Label for button to show or hide a menu"
            />
          }
        >
          <Button
            aria-label={intl.formatMessage(messages.showHideMenu)}
            aria-expanded={leftDrawerOpen}
            themeMode
            variant="filled"
            size="small"
            iconLeft={leftDrawerOpen ? <Icon id="sidebar" aria-hidden /> : <Icon id="sidebar_closed" aria-hidden />}
            onClick={onLeftDrawerToggle}
          />
        </Tooltip>
      </div>
      <div className={styles.group}>
        <span className={styles.updates}>
          <Tooltip
            content={
              <FormattedMessage
                id="global.suwaliUpdates"
                defaultMessage="Suwali updates"
                description="Navigation label for the product updates page"
              />
            }
          >
            <ButtonLink
              aria-label={intl.formatMessage(unreadCount > 0 ? messages.updatesUnread : messages.updates)}
              aria-current={onUpdates ? 'page' : undefined}
              active={onUpdates}
              themeMode
              variant="filled"
              size="small"
              iconLeft={<Icon id="megaphone" aria-hidden />}
              to={hubPath('/updates')}
            />
          </Tooltip>
          {unreadCount > 0 && <span className={styles.unreadDot} aria-hidden />}
        </span>
        <Tooltip
          content={
            <FormattedMessage
              id="global.hubSettings"
              defaultMessage="System settings"
              description="Title for main navigation to go to the settings page for this system"
            />
          }
        >
          <Button
            aria-label={intl.formatMessage(messages.hubSettings)}
            themeMode
            variant="filled"
            size="small"
            iconLeft={<Icon id="settings" aria-hidden />}
            onClick={openHubSettings}
          />
        </Tooltip>
        <Me />
      </div>
      <HubSettings />
    </header>
  );
};

export default LayoutRail;
