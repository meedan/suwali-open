import { useMemo, useState } from 'react';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';

import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchSuperAdmins, type SuperAdmin } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import Button from '@ui-components/input/Button';
import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import { SortableHeaderCell } from '@components/SortableHeader';

import styles from './Dashboard.module.css';
import PageHeader from './PageHeader';
import adminStyles from './PlatformAdmin.module.css';
import UpgradeAdminModal from './UpgradeAdminModal';
import useAdminSort, { type SortColumns, sortRows } from './useAdminSort';

const SORT_COLUMNS: SortColumns<'email' | 'access' | 'created_at'> = {
  email: 'asc',
  access: 'desc',
  created_at: 'desc',
};

const sortValue = (user: SuperAdmin, sortBy: keyof typeof SORT_COLUMNS) =>
  sortBy === 'access' ? Number(user.admin_write_access) : user[sortBy];

const PlatformAdmins = () => {
  const [upgradingUser, setUpgradingUser] = useState<SuperAdmin | null>(null);
  const { sortBy, sortDirection, headerProps } = useAdminSort(SORT_COLUMNS, 'email');

  const { data: users, isPending, isError } = useQuery({
    queryKey: ['/admin/users/super-admins'],
    queryFn: fetchSuperAdmins,
    staleTime: 5 * 60 * 1000,
  });

  const sortedUsers = useMemo(
    () => sortRows(users ?? [], user => sortValue(user, sortBy), sortDirection),
    [users, sortBy, sortDirection],
  );

  usePageTitle(
    <FormattedMessage
      id="global.platformAdmins"
      defaultMessage="Platform admins"
      description="Reusable name of the platform-admin page listing the people with platform admin access, used as its title and in links to it"
    />
  );

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="global.platformAdmins"
            defaultMessage="Platform admins"
            description="Reusable name of the platform-admin page listing the people with platform admin access, used as its title and in links to it"
          />
        )}
      />
      <section>
        <FormattedMessage
          id="admin.superAdminsDescription"
          defaultMessage="Team members with platform admin access. Write admins can modify platform settings while read-only admins have view-only access."
          description="Description for the platform admins section"
          tagName="p"
        />
        {/* No empty state: only platform admins can open this page, so the list always includes the viewer. */}
        {isPending ? (
          <TableSkeleton rows={3} />
        ) : isError ? (
          <FormattedMessage
            id="admin.superAdminsLoadFailed"
            defaultMessage="We couldn’t load the platform admins."
            description="Error shown when the list of platform admins fails to load"
            tagName="p"
          />
        ) : (
          <div className={adminStyles.tableWrapper}>
            <table>
              <thead>
                <tr>
                  <SortableHeaderCell {...headerProps('email')}>
                    <FormattedMessage
                      id="global.email"
                      defaultMessage="Email"
                      description="Reusable email label"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell {...headerProps('access')}>
                    <FormattedMessage
                      id="admin.superAdminsAccess"
                      defaultMessage="Access"
                      description="Column header for the access level of a platform admin"
                    />
                  </SortableHeaderCell>
                  <SortableHeaderCell className={adminStyles.dateColumn} {...headerProps('created_at')}>
                    <FormattedMessage
                      id="admin.hubsTableCreatedAt"
                      defaultMessage="Created"
                      description="Column header for creation date in the hubs table"
                    />
                  </SortableHeaderCell>
                  <FormattedMessage
                    id="global.actions"
                    defaultMessage="Actions"
                    description="Reusable label for actions list"
                    tagName="th"
                  />
                </tr>
              </thead>
              <tbody>
                {sortedUsers.map((user) => (
                  <tr key={user.id}>
                    <td><Link to={`/platform-admin/users/${user.id}`}>{user.email}</Link></td>
                    <td>
                      {user.admin_write_access
                        ? <FormattedMessage
                            id="admin.superAdminsAccessWrite"
                            defaultMessage="Write"
                            description="Access level label for a write platform admin"
                          />
                        : <FormattedMessage
                            id="admin.superAdminsAccessReadOnly"
                            defaultMessage="Read-only"
                            description="Access level label for a read-only platform admin"
                          />
                      }
                    </td>
                    <td className={adminStyles.dateColumn}>
                      <FormattedDate value={user.created_at} {...dateFormatOptions} />
                    </td>
                    <td>
                      {!user.admin_write_access && (
                        <Button
                          label={
                            <FormattedMessage
                              id="admin.upgradeLabel"
                              defaultMessage="Upgrade"
                              description="Label for the button that upgrades a read-only platform admin to write platform admin"
                            />
                          }
                          themeMode
                          size="small"
                          variant="filled"
                          onClick={() => setUpgradingUser(user)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <UpgradeAdminModal
          user={upgradingUser}
          open={upgradingUser !== null}
          onOpenChange={(open) => { if (!open) setUpgradingUser(null); }}
        />
      </section>
    </main>
  );
};

export default PlatformAdmins;
