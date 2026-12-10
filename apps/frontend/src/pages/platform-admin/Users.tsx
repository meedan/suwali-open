import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { defineMessages, FormattedDate, FormattedMessage, useIntl } from 'react-intl';
import { Link, useSearchParams } from 'react-router';
import { useDebounce } from 'use-debounce';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { dateFormatOptions } from '@helpers/platform-admin';

import { fetchAdminUsers } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import Button from '@ui-components/input/Button';
import TextInput from '@ui-components/input/TextInput';
import Avatar from '@ui-components/layout/Avatar';
import EmptyState from '@ui-components/layout/EmptyState';
import Icon from '@ui-components/layout/Icon';
import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import styles from './Dashboard.module.css';
import PageHeader from './PageHeader';
import adminStyles from './PlatformAdmin.module.css';
import usersStyles from './Users.module.css';

const SEARCH_DEBOUNCE_MS = 250;

const positiveInteger = (value: string | null) => (value && /^[1-9]\d*$/.test(value) ? Number(value) : null);

const messages = defineMessages({
  searchPlaceholder: {
    id: 'admin.usersSearchPlaceholder',
    defaultMessage: 'Find by name or email…',
    description: 'Placeholder for the search input on the platform-admin users page',
  },
});

const Users = () => {
  const intl = useIntl();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const page = positiveInteger(searchParams.get('page')) ?? 1;
  const [search, setSearch] = useState(q);
  const [debouncedSearch] = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);

  usePageTitle(
    <FormattedMessage
      id="global.users"
      defaultMessage="Users"
      description="Reusable name of the platform-admin page for finding people by name or email, used as its title and in links to it"
    />
  );

  // Typing replaces the history entry, so Back leaves the page instead of stepping through keystrokes
  useEffect(() => {
    if (debouncedSearch === q) return;
    setSearchParams(debouncedSearch ? { q: debouncedSearch } : {}, { replace: true });
  }, [debouncedSearch, q, setSearchParams]);

  const { data: users, isPending, isError } = useQuery({
    queryKey: ['/admin/users', q, page],
    queryFn: () => fetchAdminUsers({ q, page }),
    placeholderData: keepPreviousData,
  });

  const setPage = (next: number) => {
    setSearchParams(params => {
      if (next > 1) params.set('page', String(next));
      else params.delete('page');
      return params;
    });
  };

  const totalPages = users?.pagination.total_pages ?? 0;

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="global.users"
            defaultMessage="Users"
            description="Reusable name of the platform-admin page for finding people by name or email, used as its title and in links to it"
          />
        )}
      />
      <section>
        <TextInput
          id="user-search"
          className={usersStyles.search}
          label={
            <FormattedMessage
              id="admin.usersSearchLabel"
              defaultMessage="Find users"
              description="Label for the search input on the platform-admin users page"
            />
          }
          placeholder={intl.formatMessage(messages.searchPlaceholder)}
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          onClear={() => setSearch('')}
        />
        {isPending && <TableSkeleton rows={5} />}
        {isError && (
          <FormattedMessage
            id="admin.usersLoadFailed"
            defaultMessage="We couldn’t load the users."
            description="Error shown when the platform-admin users table fails to load"
            tagName="p"
          />
        )}
        {users && users.data.length === 0 && (
          <EmptyState
            layout="list"
            message={q
              ? <FormattedMessage id="admin.usersSearchEmpty" defaultMessage="No users match this search" description="Shown when no users match the search on the platform-admin users page" />
              : <FormattedMessage id="admin.usersEmpty" defaultMessage="No users found" description="Shown when there are no users on the platform-admin users page" />
            }
          />
        )}
        {users && users.data.length > 0 && (
          <div className={adminStyles.tableWrapper}>
            <table>
              <thead>
                <tr>
                  <FormattedMessage id="global.name" defaultMessage="Name" description="Reusable label for item name" tagName="th" />
                  <FormattedMessage id="global.email" defaultMessage="Email" description="Reusable email label" tagName="th" />
                  <FormattedMessage id="admin.usersTableHubs" defaultMessage="Hubs" description="Column header for the hubs a person belongs to on the platform-admin users page" tagName="th" />
                  <th className={clsx(adminStyles.dateColumn, usersStyles.sortedColumn)} aria-sort="descending">
                    <FormattedMessage id="admin.hubsTableCreatedAt" defaultMessage="Created" description="Column header for creation date in the hubs table" />
                    <Icon id="arrow_down" aria-hidden />
                  </th>
                  <th className={adminStyles.dateColumn}>
                    <FormattedMessage id="admin.usersTableLastActive" defaultMessage="Last active" description="Column header for the date a user last used the application" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.map(user => (
                  <tr key={user.id}>
                    <td>
                      <div className={usersStyles.userCell}>
                        <Avatar size="medium" stroke name={user.name} email={user.email} picture={user.profile_picture_url} />
                        {user.name ? <Link to={`/platform-admin/users/${user.id}`}>{user.name}</Link> : '—'}
                      </div>
                    </td>
                    <td>
                      <Link to={`/platform-admin/users/${user.id}`}>{user.email}</Link>
                      {!user.confirmed && (
                        <span className={usersStyles.unconfirmed}>
                          <FormattedMessage id="admin.usersUnconfirmed" defaultMessage="Awaiting confirmation" description="Shown under an email on the platform-admin users page when the person hasn’t confirmed their email address" />
                        </span>
                      )}
                    </td>
                    <td>
                      {user.hubs.length > 0 ? (
                        <ul className={usersStyles.hubList}>
                          {user.hubs.map(hub => (
                            <li key={hub.id}><Link to={`/platform-admin/hubs/${hub.id}`}>{hub.name}</Link></li>
                          ))}
                        </ul>
                      ) : '—'}
                    </td>
                    <td className={adminStyles.dateColumn}>
                      <FormattedDate value={user.created_at} {...dateFormatOptions} />
                    </td>
                    <td className={adminStyles.dateColumn}>
                      {user.last_active_at ? <FormattedDate value={user.last_active_at} {...dateFormatOptions} /> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className={adminStyles.pager}>
            <Button
              label={<FormattedMessage id="global.previous" defaultMessage="Previous" description="Generic button or label text for navigating back" />}
              onClick={() => setPage(page - 1)}
              disabled={page <= 1}
              size="small"
              themeMode={page <= 1}
            />
            <FormattedMessage
              id="admin.usersPageOf"
              defaultMessage="Page {page} of {total}"
              description="Pagination status on the platform-admin users table, where {page} is the current page and {total} the number of pages"
              values={{ page, total: totalPages }}
            />
            <Button
              label={<FormattedMessage id="global.next" defaultMessage="Next" description="Generic button or label text for navigating forwards" />}
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
              size="small"
              themeMode={page >= totalPages}
            />
          </div>
        )}
      </section>
    </main>
  );
};

export default Users;
