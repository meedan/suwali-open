import clsx from 'clsx';
import React from 'react';
import { defineMessages, useIntl } from 'react-intl';

import { defaultSortDirection, type Sortable, typeDefault } from '@helpers/sort';

import { type SortKey, useFilterAndSort } from '@hooks/useFilterAndSort';

import Button from '@ui-components/input/Button';
import Icon from '@ui-components/layout/Icon';

import styles from './SortableHeader.module.css';

const messages = defineMessages({
  sortAscending: {
    id: 'global.sortAscending',
    defaultMessage: 'Sort ascending',
    description: 'Reusable label for a button that changes the sort direction of a table column to ascending',
  },
  sortDescending: {
    id: 'global.sortDescending',
    defaultMessage: 'Sort descending',
    description: 'Reusable label for a button that changes the sort direction of a table column to descending',
  },
  sortByColumn: {
    id: 'global.sortByColumn',
    defaultMessage: 'Sort by this column',
    description: 'Reusable label for a button in a table column header that sorts the table by that column',
  },
});

export type SortDirection = 'asc' | 'desc';

type SortableHeaderCellProps = React.PropsWithChildren<{
  className?: string;
  colSpan?: number;
  rowSpan?: number;
  sortedDirection?: SortDirection;
  defaultDirection: SortDirection;
  onSort: (direction: SortDirection) => void;
}>;

// Column header with a sort button: always visible on the column the list is sorted by, where it flips
// the direction, and on hover or focus elsewhere, where it sorts by the column
export const SortableHeaderCell = ({ children, className, colSpan, rowSpan, sortedDirection, defaultDirection, onSort }: SortableHeaderCellProps) => {
  const intl = useIntl();
  const isSorted = sortedDirection !== undefined;
  const currentDirection = sortedDirection ?? defaultDirection;
  const nextDirection = currentDirection === 'asc' ? 'desc' : 'asc';

  const label = isSorted
    ? messages[nextDirection === 'asc' ? 'sortAscending' : 'sortDescending']
    : messages.sortByColumn;

  return (
    <th
      scope="col"
      className={clsx(styles.sortable, !isSorted && styles.unsorted, className)}
      colSpan={colSpan}
      rowSpan={rowSpan}
      aria-sort={isSorted ? (currentDirection === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      {children}
      <Button
        aria-label={intl.formatMessage(label)}
        className={styles.sortButton}
        iconLeft={<Icon aria-hidden id={currentDirection === 'asc' ? 'arrow_up' : 'arrow_down'} />}
        size="small"
        themeMode
        variant="text"
        onClick={() => onSort(isSorted ? nextDirection : currentDirection)}
      />
    </th>
  );
};

type SortableHeaderProps = React.PropsWithChildren<{
  className?: string;
  sortKey: SortKey;
  type: Sortable;
}>;

// Keeps the sort in the list's query string. Must use the same defaults as the SortModal of the list, so the
// unsorted state reads as the default sort.
const SortableHeader = ({ children, className, sortKey, type }: SortableHeaderProps) => {
  const { currentQuery, updateFilter } = useFilterAndSort({ sort_by: typeDefault[type], sort_direction: 'desc' });
  const sortedDirection = currentQuery.sort_by === sortKey
    ? (currentQuery.sort_direction === 'asc' ? 'asc' : 'desc')
    : undefined;

  return (
    <SortableHeaderCell
      className={className}
      sortedDirection={sortedDirection}
      defaultDirection={defaultSortDirection(sortKey)}
      onSort={direction => updateFilter({ sort_by: sortKey, sort_direction: direction })}
    >
      {children}
    </SortableHeaderCell>
  );
};

export default SortableHeader;
