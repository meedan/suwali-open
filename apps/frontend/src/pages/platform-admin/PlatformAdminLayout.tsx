import type { ReactNode } from 'react';
import { defineMessages, FormattedMessage, type MessageDescriptor, useIntl } from 'react-intl';
import { matchPath, Outlet, useLocation } from 'react-router';

import { useCan } from '@hooks/useCapabilities';
import { useHubPath } from '@hooks/useHubPath';

import { ButtonLink } from '@ui-components/input/Button';
import Icon from '@ui-components/layout/Icon';

import styles from './PlatformAdminLayout.module.css';

const messages = defineMessages({
  navTitle: {
    id: 'admin.navTitle',
    defaultMessage: 'Platform admin',
    description: 'Name of the platform-admin area, used as its home link in the navigation bar and as that navigation’s accessible label',
  },
  hubs: {
    id: 'admin.navHubs',
    defaultMessage: 'Hubs',
    description: 'Name of the platform-admin navigation group for the pages listing hubs, used as its link and as the accessible label of its page links',
  },
  users: {
    id: 'admin.navUsers',
    defaultMessage: 'Users',
    description: 'Name of the platform-admin navigation group for the pages listing people’s accounts, used as its link and as the accessible label of its page links',
  },
});

type Page = {
  to: string;
  // Only shown in a group's row of page links.
  label?: ReactNode;
  // Detail pages count as part of the page that lists them.
  matches: string[];
  writeAdminOnly?: boolean;
};

type Group = {
  label: ReactNode;
  // Names the row of page links; only groups with more than one page show that row.
  navLabel?: MessageDescriptor;
  pages: Page[];
};

const groups: Group[] = [
  {
    label: <FormattedMessage id="admin.navTitle" defaultMessage="Platform admin" description="Name of the platform-admin area, used as its home link in the navigation bar and as that navigation’s accessible label" />,
    pages: [{ to: '/platform-admin', matches: ['/platform-admin'] }],
  },
  {
    label: <FormattedMessage id="admin.navHubs" defaultMessage="Hubs" description="Name of the platform-admin navigation group for the pages listing hubs, used as its link and as the accessible label of its page links" />,
    navLabel: messages.hubs,
    pages: [
      {
        to: '/platform-admin/hubs',
        label: <FormattedMessage id="global.activeHubs" defaultMessage="Active hubs" description="Reusable name of the platform-admin page listing hubs that haven’t been deleted, used as its title and in links to it" />,
        matches: ['/platform-admin/hubs', '/platform-admin/hubs/:hubId'],
      },
      {
        to: '/platform-admin/churned-hubs',
        label: <FormattedMessage id="global.churnedHubs" defaultMessage="Churned hubs" description="Reusable name of the platform-admin page listing free hubs that were deleted, used as its title and in links to it" />,
        matches: ['/platform-admin/churned-hubs', '/platform-admin/hubs/:hubId/deleted'],
      },
    ],
  },
  {
    label: <FormattedMessage id="admin.navUsers" defaultMessage="Users" description="Name of the platform-admin navigation group for the pages listing people’s accounts, used as its link and as the accessible label of its page links" />,
    navLabel: messages.users,
    pages: [
      {
        to: '/platform-admin/users',
        label: <FormattedMessage id="admin.navAllUsers" defaultMessage="All users" description="Link in the platform-admin navigation to the page for finding any person by name or email" />,
        matches: ['/platform-admin/users', '/platform-admin/users/:userId'],
      },
      {
        to: '/platform-admin/attention',
        label: <FormattedMessage id="global.usersNeedingAttention" defaultMessage="Users needing attention" description="Reusable name of the platform-admin page listing people who may need help from support, used as its title and in links to it" />,
        matches: ['/platform-admin/attention'],
      },
      {
        to: '/platform-admin/platform-admins',
        label: <FormattedMessage id="global.platformAdmins" defaultMessage="Platform admins" description="Reusable name of the platform-admin page listing the people with platform admin access, used as its title and in links to it" />,
        matches: ['/platform-admin/platform-admins'],
        writeAdminOnly: true,
      },
    ],
  },
  {
    label: <FormattedMessage id="admin.navReports" defaultMessage="Reports" description="Name of the platform-admin navigation group for the pages listing reports, such as reported chatbot messages" />,
    pages: [
      {
        to: '/platform-admin/message-reports',
        label: <FormattedMessage id="admin.messageReportsLabel" defaultMessage="Message reports" description="Label for links that open the message reports page" />,
        matches: ['/platform-admin/message-reports'],
      },
    ],
  },
  {
    label: <FormattedMessage id="admin.navExport" defaultMessage="Export" description="Name of the platform-admin navigation group for the pages that export data, such as a hub’s conversations" />,
    pages: [
      {
        to: '/platform-admin/export-hub-conversations',
        label: <FormattedMessage id="admin.exportHubConversationsLabel" defaultMessage="Export conversations" description="Name of the platform-admin page for exporting a hub’s conversations, used as its title and in links to it; names the page, not the action of exporting" />,
        matches: ['/platform-admin/export-hub-conversations'],
      },
    ],
  },
];

const PlatformAdminLayout = () => {
  const intl = useIntl();
  const { pathname } = useLocation();
  const hubPath = useHubPath();
  const isWriteAdmin = useCan('IS_WRITE_ADMIN').allowed;

  const isCurrent = (page: Page) => page.matches.some(pattern => matchPath(pattern, pathname));
  const visibleGroups = groups.map(group => ({ ...group, pages: group.pages.filter(page => isWriteAdmin || !page.writeAdminOnly) }));
  const currentGroup = visibleGroups.find(group => group.pages.some(isCurrent));
  const hasPagesRow = (group: Group) => !!group.navLabel && group.pages.length > 1;

  return (
    <>
      <header className={styles.platformAdminBar}>
        <div className={styles.primaryRow}>
          <nav aria-label={intl.formatMessage(messages.navTitle)}>
            <ul>
              {visibleGroups.map(group => (
                <li key={group.pages[0].to}>
                  <ButtonLink
                    to={group.pages[0].to}
                    // With a row of page links, that row marks the page and the group is only the current section
                    aria-current={group === currentGroup ? (hasPagesRow(group) ? 'true' : 'page') : undefined}
                    active={group === currentGroup}
                    label={group.label}
                    size="medium"
                    themeMode
                    variant="menu"
                  />
                </li>
              ))}
            </ul>
          </nav>
          <ButtonLink
            className={styles.exitLink}
            to={hubPath('/dashboard')}
            iconLeft={<Icon id="arrow_left" className="icon-flip-rtl" aria-hidden />}
            label={
              <FormattedMessage
                id="admin.navBackToApp"
                defaultMessage="Back to Suwali"
                description="Link in the platform-admin navigation bar that leaves platform-admin for the main app"
              />
            }
            size="small"
            themeMode
            variant="text"
          />
        </div>
        {currentGroup?.navLabel && hasPagesRow(currentGroup) && (
          <nav aria-label={intl.formatMessage(currentGroup.navLabel)} className={styles.pagesRow}>
            <ul>
              {currentGroup.pages.map(page => (
                <li key={page.to}>
                  <ButtonLink
                    to={page.to}
                    aria-current={isCurrent(page) ? 'page' : undefined}
                    active={isCurrent(page)}
                    label={page.label}
                    size="small"
                    themeMode
                    variant="menu"
                  />
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <Outlet />
    </>
  );
};

export default PlatformAdminLayout;
