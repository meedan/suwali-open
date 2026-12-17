import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { fetchAdminChurnedHubs } from '@services/AdminService';

import ChurnedHubs from './ChurnedHubs';

vi.mock('@services/AdminService');
vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));

const renderPage = (path = '/') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <IntlProvider locale="en" messages={{}}>
          <ChurnedHubs />
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('ChurnedHubs', () => {
  it('lists churned hubs under its own heading, linking each to its deleted-hub page', async () => {
    vi.mocked(fetchAdminChurnedHubs).mockResolvedValue([
      { hub_id: 42, hub_name: 'Gone Hub', organization_name: 'Acme Org', plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-03-01T00:00:00Z' },
    ]);

    renderPage();

    expect(screen.getByRole('heading', { name: 'Churned hubs', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Gone Hub' })).toHaveAttribute('href', '/platform-admin/hubs/42/deleted');
    expect(screen.getByRole('row', { name: /Gone Hub Acme Org free/ })).toBeInTheDocument();
  });

  it('shows an empty state when no hubs have churned', async () => {
    vi.mocked(fetchAdminChurnedHubs).mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText('No hubs have churned')).toBeInTheDocument();
  });

  it('doesn’t claim no hubs have churned while the list is loading', () => {
    vi.mocked(fetchAdminChurnedHubs).mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.queryByText('No hubs have churned')).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /^Hub/ })).not.toBeInTheDocument();
  });

  it('says the list failed to load instead of showing it as empty', async () => {
    vi.mocked(fetchAdminChurnedHubs).mockRejectedValue(new Error('boom'));

    renderPage();

    expect(await screen.findByText('We couldn’t load the churned hubs.')).toBeInTheDocument();
    expect(screen.queryByText('No hubs have churned')).not.toBeInTheDocument();
  });

  it('lists the most recently deleted first, and sorts by another column from its header', async () => {
    vi.mocked(fetchAdminChurnedHubs).mockResolvedValue([
      { hub_id: 1, hub_name: 'beta', organization_name: null, plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-02-01T00:00:00Z' },
      { hub_id: 2, hub_name: 'Alpha', organization_name: 'Org', plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-03-01T00:00:00Z' },
      { hub_id: 3, hub_name: 'Gamma', organization_name: 'Acme', plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-01-15T00:00:00Z' },
    ]);
    const hubNames = () => screen.getAllByRole('link').map(link => link.textContent);

    renderPage();

    await screen.findByRole('link', { name: 'Alpha' });
    expect(hubNames()).toEqual(['Alpha', 'beta', 'Gamma']);
    expect(screen.getByRole('columnheader', { name: /^Deleted/ })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(within(screen.getByRole('columnheader', { name: /^Organization/ })).getByRole('button', { name: 'Sort by this column' }));
    // Hubs without an organization go last
    expect(hubNames()).toEqual(['Gamma', 'Alpha', 'beta']);

    fireEvent.click(within(screen.getByRole('columnheader', { name: /^Organization/ })).getByRole('button', { name: 'Sort descending' }));
    expect(hubNames()).toEqual(['Alpha', 'Gamma', 'beta']);
  });

  it('sorts by the column in the URL', async () => {
    vi.mocked(fetchAdminChurnedHubs).mockResolvedValue([
      { hub_id: 1, hub_name: 'beta', organization_name: null, plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-02-01T00:00:00Z' },
      { hub_id: 2, hub_name: 'Alpha', organization_name: null, plan_at_deletion: 'free', created_at: '2026-01-01T00:00:00Z', deleted_at: '2026-03-01T00:00:00Z' },
    ]);

    renderPage('/?sort_by=hub_name&sort_direction=desc');

    await screen.findByRole('link', { name: 'Alpha' });
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(['beta', 'Alpha']);
    expect(screen.getByRole('columnheader', { name: /^Hub/ })).toHaveAttribute('aria-sort', 'descending');
  });
});
