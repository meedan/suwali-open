import { useMemo } from 'react';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';

import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchAdminChurnedHubs } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import EmptyState from '@ui-components/layout/EmptyState';
import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import { SortableHeaderCell } from '@components/SortableHeader';

import styles from './Dashboard.module.css';
import PageHeader from './PageHeader';
import adminStyles from './PlatformAdmin.module.css';
import useAdminSort, { type SortColumns, sortRows } from './useAdminSort';

const SORT_COLUMNS: SortColumns<'hub_name' | 'organization_name' | 'plan_at_deletion' | 'created_at' | 'deleted_at'> = {
  hub_name: 'asc',
  organization_name: 'asc',
  plan_at_deletion: 'asc',
  created_at: 'desc',
  deleted_at: 'desc',
};

const ChurnedHubs = () => {
  const { sortBy, sortDirection, headerProps } = useAdminSort(SORT_COLUMNS, 'deleted_at');

  const { data: churnedHubs, isPending, isError } = useQuery({
    queryKey: ['/admin/hubs/churned'],
    queryFn: fetchAdminChurnedHubs,
    staleTime: 5 * 60 * 1000,
  });

  const sortedHubs = useMemo(
    () => sortRows(churnedHubs ?? [], hub => hub[sortBy], sortDirection),
    [churnedHubs, sortBy, sortDirection],
  );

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
          defaultMessage="Hubs that were deleted while on a free plan."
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
                  <SortableHeaderCell {...headerProps('hub_name')}>
                    <FormattedMessage
                      id="global.hub"
                      defaultMessage="Hub"
                      description="Reusable label or title for the word hub that describes an organization’s workspace"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell {...headerProps('organization_name')}>
                    <FormattedMessage
                      id="global.organization"
                      defaultMessage="Organization"
                      description="Generic label or title for an organization in the system items"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell {...headerProps('plan_at_deletion')}>
                    <FormattedMessage
                      id="global.planAtDeletion"
                      defaultMessage="Plan at deletion"
                      description="Label for the hub’s plan at the time it was deleted"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell className={adminStyles.dateColumn} {...headerProps('created_at')}>
                    <FormattedMessage
                      id="global.created"
                      defaultMessage="Created"
                      description="Generic label or title for created items"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell className={adminStyles.dateColumn} {...headerProps('deleted_at')}>
                    <FormattedMessage
                      id="global.deleted"
                      defaultMessage="Deleted"
                      description="Generic label or title for deleted items"
                    />
                  </SortableHeaderCell>
                </tr>
              </thead>
              <tbody>
                {sortedHubs.map((hub) => (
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
