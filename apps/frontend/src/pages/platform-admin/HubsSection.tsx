import { useMemo, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { getHubOverallStatus, type HubPlanFilter, type HubStatusFilter } from '@helpers/platform-admin';

import type { AdminHub } from '@services/AdminService';

import EmptyState from '@ui-components/layout/EmptyState';

import { SortableHeaderCell } from '@components/SortableHeader';

import HubFilterControls from './HubFilterControls';
import HubTableRow from './HubTableRow';
import adminStyles from './PlatformAdmin.module.css';
import useAdminSort, { type SortColumns, sortRows } from './useAdminSort';

// Plan, the limits and the activity columns aren't sortable: plans have no order, and the others show a limit or a
// status rather than the value they would sort by
const SORT_COLUMNS: SortColumns<'name' | 'users_count' | 'active_external_users_count' | 'sources_count' | 'documents_count' | 'created_at'> = {
  name: 'asc',
  users_count: 'desc',
  active_external_users_count: 'desc',
  sources_count: 'desc',
  documents_count: 'desc',
  created_at: 'desc',
};

// Hubs on a trial show no end-user count, so they go last rather than among the hubs with none
const sortValue = (hub: AdminHub, sortBy: keyof typeof SORT_COLUMNS) =>
  sortBy === 'active_external_users_count' && hub.trial_active && hub.plan !== 'free_unrestricted' ? null : hub[sortBy];

interface HubsSectionProps {
  hubs: AdminHub[] | undefined;
}

const HubsSection = ({ hubs }: HubsSectionProps) => {
  const [hubStatusFilter, setHubStatusFilter] = useState<HubStatusFilter>('all');
  const [hubPlanFilter, setHubPlanFilter] = useState<HubPlanFilter>('all');
  const [hubSearch, setHubSearch] = useState('');
  const { sortBy, sortDirection, headerProps } = useAdminSort(SORT_COLUMNS, 'created_at');

  const hubCounts = useMemo(() => ({
    statuses: {
      green: hubs?.filter(h => getHubOverallStatus(h) === 'green').length ?? 0,
      yellow: hubs?.filter(h => getHubOverallStatus(h) === 'yellow').length ?? 0,
      pink: hubs?.filter(h => getHubOverallStatus(h) === 'pink').length ?? 0,
    },
    plans: {
      free: hubs?.filter(h => h.plan === 'free' && !h.trial_expired).length ?? 0,
      free_unrestricted: hubs?.filter(h => h.plan === 'free_unrestricted' && !h.trial_expired).length ?? 0,
      subsidized: hubs?.filter(h => h.plan === 'subsidized').length ?? 0,
      standard: hubs?.filter(h => h.plan === 'standard').length ?? 0,
      pro: hubs?.filter(h => h.plan === 'pro').length ?? 0,
      enterprise: hubs?.filter(h => h.plan === 'enterprise').length ?? 0,
      expired_trial: hubs?.filter(h => h.trial_expired).length ?? 0,
    },
  }), [hubs]);

  const filteredHubs = useMemo(() => {
    if (!hubs) return [];
    let result = hubs;
    if (hubStatusFilter !== 'all') {
      result = result.filter(h => getHubOverallStatus(h) === hubStatusFilter);
    }
    if (hubPlanFilter !== 'all') {
      result = result.filter(h =>
        hubPlanFilter === 'expired_trial'
          ? h.trial_expired
          : h.plan === hubPlanFilter && !h.trial_expired
      );
    }
    const term = hubSearch.trim().toLowerCase();
    if (term) {
      result = result.filter(h =>
        h.name.toLowerCase().includes(term)
      );
    }
    return sortRows(result, hub => sortValue(hub, sortBy), sortDirection);
  }, [hubs, hubStatusFilter, hubPlanFilter, hubSearch, sortBy, sortDirection]);

  return (
    <section>
      <HubFilterControls
        hubsCount={hubs?.length ?? 0}
        hubStatusFilter={hubStatusFilter}
        onStatusFilterChange={setHubStatusFilter}
        hubPlanFilter={hubPlanFilter}
        onPlanFilterChange={setHubPlanFilter}
        hubSearch={hubSearch}
        onSearchChange={setHubSearch}
        statusCounts={hubCounts.statuses}
        planCounts={hubCounts.plans}
      />
      <div className={adminStyles.tableWrapper}>
        <table>
          <thead>
            <tr>
              <SortableHeaderCell rowSpan={2} {...headerProps('name')}>
                <FormattedMessage
                  id="global.name"
                  defaultMessage="Name"
                  description="Reusable label for item name"
                />
              </SortableHeaderCell>
              <th rowSpan={2}>
                <FormattedMessage
                  id="admin.hubsTablePlan"
                  defaultMessage="Plan"
                  description="Column header for hub plan in the hubs table"
                />
              </th>
              <SortableHeaderCell rowSpan={2} {...headerProps('users_count')}>
                <FormattedMessage
                  id="admin.hubsTableUsers"
                  defaultMessage="People"
                  description="Column header for user count in the hubs table"
                />
              </SortableHeaderCell>
              <SortableHeaderCell rowSpan={2} {...headerProps('active_external_users_count')}>
                <FormattedMessage
                  id="admin.hubsTableMonthlyContacts"
                  defaultMessage="Active end-users"
                  description="Column header for monthly active end-users in the hubs table"
                />
              </SortableHeaderCell>
              <th className={adminStyles.colGroupHeader} colSpan={3}>
                <FormattedMessage
                  id="admin.hubsTablePlanLimits"
                  defaultMessage="Plan limits"
                  description="Column group header for messages, data sources, and documents in the hubs table"
                />
              </th>
              <th className={adminStyles.colGroupHeader} colSpan={2}>
                <FormattedMessage
                  id="global.conversations"
                  defaultMessage="Conversations"
                  description="Reusable label for Conversations page or list title"
                />
              </th>
              <SortableHeaderCell className={adminStyles.dateColumn} rowSpan={2} {...headerProps('created_at')}>
                <FormattedMessage
                  id="admin.hubsTableCreatedAt"
                  defaultMessage="Created"
                  description="Column header for creation date in the hubs table"
                />
              </SortableHeaderCell>
              <th className={adminStyles.enterHub} rowSpan={2} />
            </tr>
            <tr>
              <FormattedMessage
                id="global.messages"
                defaultMessage="Messages"
                description="Reusable label for messages list or count"
                tagName="th"
              />
              <SortableHeaderCell {...headerProps('sources_count')}>
                <FormattedMessage
                  id="global.dataSources"
                  defaultMessage="Data sources"
                  description="Reusable label for Data Sources page or list title"
                />
              </SortableHeaderCell>
              <SortableHeaderCell {...headerProps('documents_count')}>
                <FormattedMessage
                  id="global.documents"
                  defaultMessage="Documents"
                  description="Reusable label for documents page or list title"
                />
              </SortableHeaderCell>
              <th className={adminStyles.noTextColumn}>
                <FormattedMessage
                  id="admin.hubsTableInternalActivity"
                  defaultMessage="Internal"
                  description="Column header for internal conversation activity in the hubs table"
                />
              </th>
              <th className={adminStyles.noTextColumn}>
                <FormattedMessage
                  id="admin.hubsTableExternalActivity"
                  defaultMessage="External"
                  description="Column header for external conversation activity in the hubs table"
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredHubs.map((hub) => <HubTableRow key={hub.id} hub={hub} />)}
            {hubs && filteredHubs.length === 0 && (
              <tr>
                <td colSpan={12}>
                  <EmptyState
                    message={
                      hubStatusFilter === 'all' && hubPlanFilter === 'all' && !hubSearch.trim()
                        ? (
                          <FormattedMessage
                            id="admin.hubsEmpty"
                            defaultMessage="No hubs found"
                            description="Shown when the hubs table has no results"
                          />
                        ) : (
                          <FormattedMessage
                            id="admin.hubsFilteredEmpty"
                            defaultMessage="No hubs match this filter"
                            description="Shown when the hubs table filter returns no results"
                          />
                        )
                    }
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default HubsSection;
