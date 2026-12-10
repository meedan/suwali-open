import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { UseQueryResult } from '@tanstack/react-query';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';

import { ToastProvider } from '@hooks/useToast';

import UsersNeedingAttention from './UsersNeedingAttention';

vi.mock('@tanstack/react-query', async () => ({
  ...(await vi.importActual('@tanstack/react-query')),
  useQuery: vi.fn(),
}));

vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));

vi.mock('@components/Can', () => ({ Can: () => null }));

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <IntlProvider locale="en" messages={{}}>
          <TooltipPrimitive.Provider>
            <ToastProvider>
              <UsersNeedingAttention />
            </ToastProvider>
          </TooltipPrimitive.Provider>
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const queryResult = (data: unknown) => ({ data, isPending: false, error: null, status: 'success' }) as UseQueryResult<unknown, unknown>;

const emptyLists: Record<string, unknown> = {
  '/admin/users/unconfirmed': [],
  '/admin/users/no-hub': [],
  '/admin/users/pending-approval': [],
  '/admin/users/inactive': { threshold_days: 30, users: [] },
};

const mockQueries = (dataByPath: Record<string, unknown>) =>
  vi.mocked(useQuery).mockImplementation((options) => queryResult({ ...emptyLists, ...dataByPath }[(options.queryKey as string[])[0]]));

describe('UsersNeedingAttention', () => {
  it('shows the empty state for each attention list when there are no users', () => {
    mockQueries({});

    renderPage();

    expect(screen.getAllByText('None')).toHaveLength(4);
    expect(screen.getByRole('heading', { name: 'Pending hub approval (0)' })).toBeInTheDocument();
  });

  it('links to each list from the jump links, with its count', () => {
    mockQueries({ '/admin/users/no-hub': [{ email: 'loner@example.com', hub_name: null, created_at: '2024-01-01T00:00:00Z', requested_at: null }] });

    renderPage();

    const jumpLinks = within(screen.getByRole('navigation', { name: 'Page sections' })).getAllByRole('link');
    expect(jumpLinks.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Pending hub approval (0)', '#pending-approval'],
      ['Unconfirmed accounts (0)', '#unconfirmed'],
      ['Not a member of any hub (1)', '#no-hub'],
      ['Inactive editors (0)', '#inactive'],
    ]);
    expect(screen.getByRole('heading', { name: 'Not a member of any hub (1)' }).closest('section')).toHaveAttribute('id', 'no-hub');
  });

  it('uses a stable composite key for attention users with the same email across hubs', () => {
    mockQueries({
      '/admin/users/pending-approval': [
        { email: 'shared@example.com', hub_name: 'Hub A', created_at: '2024-01-01T00:00:00Z', requested_at: '2024-02-01T00:00:00Z' },
        { email: 'shared@example.com', hub_name: 'Hub B', created_at: '2024-01-01T00:00:00Z', requested_at: '2024-03-01T00:00:00Z' },
      ],
    });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Pending hub approval (2)' })).toBeInTheDocument();
    expect(screen.getAllByText('shared@example.com')).toHaveLength(2);
    expect(screen.getByText('Hub A')).toBeInTheDocument();
    expect(screen.getByText('Hub B')).toBeInTheDocument();
  });

  it('lists inactive editors and describes the cutoff the API reported', () => {
    mockQueries({
      '/admin/users/inactive': {
        threshold_days: 30,
        users: [{ id: 9, email: 'dormant@example.com', hub_name: 'Quiet Hub', hub_id: 3, created_at: '2024-01-01T00:00:00Z', requested_at: null, last_login_at: null, last_active_at: '2024-02-01T00:00:00Z' }],
      },
    });

    renderPage();

    expect(screen.getByText('Editors who have not used Suwali in the past 30 days')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inactive editors (1)' })).toBeInTheDocument();
    expect(screen.getByText('dormant@example.com')).toBeInTheDocument();
  });
});
