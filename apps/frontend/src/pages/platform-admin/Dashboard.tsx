import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useQuery } from '@tanstack/react-query';

import { fetchPlatformStatistics } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import styles from './Dashboard.module.css';
import NeedsAttention from './NeedsAttention';
import PageHeader from './PageHeader';
import PlatformAnalytics from './PlatformAnalytics';
import PlatformTotals from './PlatformTotals';

const messages = defineMessages({
  jumpLinksLabel: {
    id: 'admin.jumpLinksLabel',
    defaultMessage: 'Page sections',
    description: 'Accessible label for the jump links to the sections of a platform-admin page',
  },
});

const Dashboard = () => {
  const intl = useIntl();

  usePageTitle(
    <FormattedMessage
      id="admin.dashboardPageTitle"
      defaultMessage="Platform admin"
      description="Browser page title for the platform admin dashboard"
    />
  );

  // Same query as the analytics section, so the jump link shows the count its heading does
  const { data } = useQuery({
    queryKey: ['/admin/statistics'],
    queryFn: () => fetchPlatformStatistics({ group_by: 'week' }),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="global.adminDashboardTitle"
            defaultMessage="Admin dashboard"
            description="Title for the admin dashboard page or link to the dashboard"
          />
        )}
      />
      <nav aria-label={intl.formatMessage(messages.jumpLinksLabel)} className={styles.jumpLinks}>
        <ol>
          <li>
            <a href="#hubs-attention">
              <FormattedMessage id="admin.hubsNeedingAttentionTitle" defaultMessage="Hubs needing attention" description="Title of the platform-admin dashboard section listing hubs that need follow-up, also used as its jump link" />
            </a>
          </li>
          <li>
            <a href="#users-attention">
              <FormattedMessage id="admin.usersNeedingAttentionTitle" defaultMessage="Users needing attention" description="Title of the platform-admin dashboard section listing people who need follow-up, also used as its jump link" />
            </a>
          </li>
          <li>
            <a href="#totals">
              <FormattedMessage id="admin.platformTotalsTitle" defaultMessage="Totals for reports" description="Title of the platform-admin dashboard section with totals of hubs, organizations, and end-users to quote in funder and annual reports, also used as its jump link" />
            </a>
          </li>
          <li>
            <a href="#analytics">
              <FormattedMessage
                id="admin.analyticsTitle"
                defaultMessage="Active hubs today ({count})"
                description="Title of the platform-admin dashboard section with current numbers across the hubs that exist now; {count} is how many there are; also used as its jump link"
                values={{ count: data?.global_counts?.hubs ?? 0 }}
              />
            </a>
          </li>
          <li>
            <a href="#trends">
              <FormattedMessage id="admin.weeklyTrendsTitle" defaultMessage="Weekly activity" description="Title of the platform-admin dashboard section with weekly charts of questions, messages, hubs, and documents, also used as its jump link" />
            </a>
          </li>
        </ol>
      </nav>
      <NeedsAttention />
      <PlatformTotals />
      <PlatformAnalytics />
    </main>
  );
};

export default Dashboard;
