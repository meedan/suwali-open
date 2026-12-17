import { useSearchParams } from 'react-router';

import type { SortDirection } from '@components/SortableHeader';

// The direction each sortable column starts in: text A to Z, dates and counts newest and most first
export type SortColumns<K extends string> = Record<K, SortDirection>;

type SortValue = string | number | null | undefined;

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

// Rows without a value go last in either direction; ties keep the order the rows came in
export const sortRows = <T>(rows: T[], value: (row: T) => SortValue, direction: SortDirection): T[] => {
  const sign = direction === 'asc' ? 1 : -1;

  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      const aMissing = a.value === null || a.value === undefined || a.value === '';
      const bMissing = b.value === null || b.value === undefined || b.value === '';
      if (aMissing || bMissing) return aMissing === bMissing ? a.index - b.index : (aMissing ? 1 : -1);

      const compared = typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : collator.compare(String(a.value), String(b.value));
      return compared * sign || a.index - b.index;
    })
    .map(({ row }) => row);
};

// Keeps a platform-admin table's sort in the address, so it survives opening a row and coming back. Uses the
// sort_by and sort_direction names the CMS API reads, and leaves them out for the table's default sort.
const useAdminSort = <K extends string>(columns: SortColumns<K>, defaultSortBy: NoInfer<K>) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('sort_by');
  const sortBy = requested !== null && Object.prototype.hasOwnProperty.call(columns, requested) ? requested as K : defaultSortBy;
  const requestedDirection = searchParams.get('sort_direction');
  const sortDirection: SortDirection = requestedDirection === 'asc' || requestedDirection === 'desc'
    ? requestedDirection
    : columns[sortBy];

  const setSort = (key: K, direction: SortDirection) => {
    setSearchParams(params => {
      if (key === defaultSortBy && direction === columns[key]) {
        params.delete('sort_by');
        params.delete('sort_direction');
      } else {
        params.set('sort_by', key);
        params.set('sort_direction', direction);
      }
      // A new order starts from the top
      params.delete('page');
      return params;
    });
  };

  // Spread on a SortableHeaderCell
  const headerProps = (key: K) => ({
    sortedDirection: sortBy === key ? sortDirection : undefined,
    defaultDirection: columns[key],
    onSort: (direction: SortDirection) => setSort(key, direction),
  });

  return { sortBy, sortDirection, headerProps };
};

export default useAdminSort;
