import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { type AdminUserSearchResult, fetchAdminUsers } from '@services/AdminService';

import Users from './Users';

vi.mock('@services/AdminService');
vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));

const LocationProbe = () => {
  const { search } = useLocation();
  return <output aria-label="location">{search}</output>;
};

const renderUsers = (path = '/platform-admin/users') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <IntlProvider locale="en" messages={{}}>
          <TooltipPrimitive.Provider>
            <Routes>
              <Route path="/platform-admin/users" element={<><Users /><LocationProbe /></>} />
            </Routes>
          </TooltipPrimitive.Provider>
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const buildUser = (overrides: Partial<AdminUserSearchResult> = {}): AdminUserSearchResult => ({
  id: 7,
  name: 'Ana Silva',
  email: 'ana@example.com',
  profile_picture_url: null,
  created_at: '2026-11-01T00:00:00Z',
  confirmed: true,
  last_active_at: null,
  hubs: [],
  ...overrides,
});

const pageOf = (data: AdminUserSearchResult[], current_page = 1, total_pages = 1) => ({
  data,
  pagination: { current_page, per_page: 100, total_pages, total_count: data.length },
});

describe('Users', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminUsers).mockReset();
  });

  it('lists users with links to their details and hubs', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue(pageOf([
      buildUser({ confirmed: false, hubs: [{ id: 4, name: 'Hub A' }, { id: 5, name: 'Hub B' }] }),
    ]));

    renderUsers();

    const row = await screen.findByRole('row', { name: /Ana Silva/ });
    expect(within(row).getByRole('link', { name: 'Ana Silva' })).toHaveAttribute('href', '/platform-admin/users/7');
    expect(within(row).getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', '/platform-admin/users/7');
    expect(within(row).getByRole('link', { name: 'Hub B' })).toHaveAttribute('href', '/platform-admin/hubs/5');
    expect(within(row).getByText('Awaiting confirmation')).toBeInTheDocument();
    expect(fetchAdminUsers).toHaveBeenCalledWith({ q: '', page: 1 });
    expect(screen.getByRole('columnheader', { name: 'Created' })).toHaveAttribute('aria-sort', 'descending');
  });

  it('searches from the URL and puts new searches in it, back on the first page', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue(pageOf([buildUser()]));

    renderUsers('/platform-admin/users?q=ana&page=2');

    expect(screen.getByRole('searchbox', { name: 'Find users' })).toHaveValue('ana');
    await waitFor(() => expect(fetchAdminUsers).toHaveBeenCalledWith({ q: 'ana', page: 2 }));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Find users' }), { target: { value: ' grace ' } });

    await waitFor(() => expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent('?q=grace'));
    await waitFor(() => expect(fetchAdminUsers).toHaveBeenCalledWith({ q: 'grace', page: 1 }));
  });

  it('says when no users match the search', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue(pageOf([]));

    renderUsers('/platform-admin/users?q=nobody');

    expect(await screen.findByText('No users match this search')).toBeInTheDocument();
  });

  it('pages through the results', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue(pageOf([buildUser()], 1, 3));

    renderUsers();

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(fetchAdminUsers).toHaveBeenCalledWith({ q: '', page: 2 }));
    expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent('?page=2');
  });
});
