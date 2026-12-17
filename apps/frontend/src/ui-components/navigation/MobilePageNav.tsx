import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useLocation } from 'react-router';

import Button from '@ui-components/input/Button';
import { ToggleGroup, ToggleGroupItem } from '@ui-components/input/ToggleGroup';
import Icon from '@ui-components/layout/Icon';
import { Modal } from '@ui-components/layout/Modal';
import MainPagesNav from '@ui-components/navigation/MainPagesNav';

import Hub, { HubList } from '@components/Hub';
import Me from '@components/Me';

import styles from "./MobilePageNav.module.css";

const messages = defineMessages({
  mainMenu: {
    id: 'global.mainMenu',
    defaultMessage: 'Main menu',
    description: 'Reusable label for the menu that lists the app’s main pages',
  },
});

type MobilePageNavProps = {
  currentValue?: string;
  left?: string | React.ReactNode;
  main?: string | React.ReactNode;
  right?: string | React.ReactNode;
  onChange?: (newValue: string) => void;
};

const MobilePageNav = ({
  currentValue,
  left,
  main,
  right,
  onChange
}: MobilePageNavProps) => {
  const intl = useIntl();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPathname, setMenuPathname] = useState(pathname);
  const [hubListOpen, setHubListOpen] = useState(false);

  // Switching hubs on the dashboard keeps this page mounted, so close the menu once it has navigated
  if (pathname !== menuPathname) {
    setMenuPathname(pathname);
    setMenuOpen(false);
    setHubListOpen(false);
  }

  return (
    <footer className={styles.mobilePageNav}>
      <Modal
        className={styles.mobileMainPageNav}
        size="large"
        title={
          <FormattedMessage
            id="global.mainMenu"
            defaultMessage="Main menu"
            description="Reusable label for the menu that lists the app’s main pages"
          />
        }
        hideTitle
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open);
          if (!open) setHubListOpen(false);
        }}
        trigger={
          <Button
            aria-label={intl.formatMessage(messages.mainMenu)}
            iconLeft={<Icon id="list" aria-hidden />}
            size="medium"
            themeMode
          />
        }
        body={
          <div className={styles.mobileMenuBody}>
            <Hub
              className={styles.mobileHub}
              avatar
              name
              hubListOpen={hubListOpen}
              onToggleHubList={() => setHubListOpen((open) => !open)}
            />
            {hubListOpen ? <HubList className={styles.mobileHubList} /> : <MainPagesNav />}
          </div>
        }
      >
      </Modal>
      <nav>
        <ToggleGroup
          defaultValue="mobile-main"
          type="single"
          size="small"
          onValueChange={onChange}
          value={currentValue}
        >
          { left &&
            <ToggleGroupItem value="mobile-left">
              {left}
            </ToggleGroupItem>
          }
          { main &&
            <ToggleGroupItem value="mobile-main">
              {main}
            </ToggleGroupItem>
          }
          { right &&
            <ToggleGroupItem value="mobile-right">
              {right}
            </ToggleGroupItem>
          }
        </ToggleGroup>
      </nav>
      <Me avatarOnly />
    </footer>
  );
}

export default MobilePageNav;
