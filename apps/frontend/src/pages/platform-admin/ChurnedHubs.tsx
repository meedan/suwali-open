import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';

import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchAdminChurnedHubs } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import EmptyState from '@ui-components/layout/EmptyState';
import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import styles from './Dashboard.module.css';
import PageHeader from './PageHeader';
import adminStyles from './PlatformAdmin.module.css';

const ChurnedHubs = () => {

  const { data: churnedHubs, isPending, isError } = useQuery({
    queryKey: ['/admin/hubs/churned'],
    queryFn: fetchAdminChurnedHubs,
    staleTime: 5 * 60 * 1000,
  });

  usePageTitle(
    <FormattedMessage
      id="global.churnedHubs"
      defaultMessage="Churned hubs"
      description="Reusable name of the platform-admin page listing free hubs that were deleted, used as its title and in links to it"
    />
  );

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="global.churnedHubs"
            defaultMessage="Churned hubs"
            description="Reusable name of the platform-admin page listing free hubs that were deleted, used as its title and in links to it"
          />
        )}
      />
      <section>
        <FormattedMessage
          id="admin.churnedHubsDescription"
          defaultMessage="Hubs that were deleted while on a free plan, most recently deleted first."
          description="Description at the top of the platform-admin page listing churned hubs"
          tagName="p"
        />
        {isPending ? (
          <TableSkeleton rows={5} />
        ) : isError ? (
          <FormattedMessage
            id="admin.churnedHubsLoadFailed"
            defaultMessage="We couldn’t load the churned hubs."
            description="Error shown when the list of churned hubs fails to load"
            tagName="p"
          />
        ) : churnedHubs.length === 0 ? (
          <EmptyState
            layout="list"
            message={
              <FormattedMessage
                id="admin.churnedHubsEmpty"
                defaultMessage="No hubs have churned"
                description="Shown when there are no churned hubs to list"
              />
            }
          />
        ) : (
          <div className={adminStyles.tableWrapper}>
            <table>
              <thead>
                <tr>
                  <FormattedMessage
                    id="global.hub"
                    defaultMessage="Hub"
                    description="Reusable label or title for the word hub that describes an organization’s workspace"
                    tagName="th"
                  />
                  <FormattedMessage
                    id="global.organization"
                    defaultMessage="Organization"
                    description="Generic label or title for an organization in the system items"
                    tagName="th"
                  />
                  <FormattedMessage
                    id="global.planAtDeletion"
                    defaultMessage="Plan at deletion"
                    description="Label for the hub’s plan at the time it was deleted"
                    tagName="th"
                  />
                  <th className={adminStyles.dateColumn}>
                    <FormattedMessage
                      id="global.created"
                      defaultMessage="Created"
                      description="Generic label or title for created items"
                    />
                  </th>
                  <th className={adminStyles.dateColumn}>
                    <FormattedMessage
                      id="global.deleted"
                      defaultMessage="Deleted"
                      description="Generic label or title for deleted items"
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {churnedHubs.map((hub) => (
                  <tr key={hub.hub_id}>
                    <td><Link to={`/platform-admin/hubs/${hub.hub_id}/deleted`}>{hub.hub_name}</Link></td>
                    <td>{hub.organization_name ?? '—'}</td>
                    <td>{hub.plan_at_deletion}</td>
                    <td className={adminStyles.dateColumn}><FormattedDate value={hub.created_at} {...dateFormatOptions} /></td>
                    <td className={adminStyles.dateColumn}><FormattedDate value={hub.deleted_at} {...dateFormatOptions} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};

export default ChurnedHubs;
