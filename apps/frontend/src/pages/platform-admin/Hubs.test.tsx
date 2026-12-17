import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { UseQueryResult } from '@tanstack/react-query';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { ToastProvider } from '@hooks/useToast';

import Hubs from './Hubs';

vi.mock('@tanstack/react-query', async () => ({
  ...(await vi.importActual('@tanstack/react-query')),
  useQuery: vi.fn(),
}));

vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));

vi.mock('@components/Can', () => ({ Can: () => null }));

const renderWithProviders = (node: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <IntlProvider locale="en" messages={{}}>
          <TooltipPrimitive.Provider>
            <ToastProvider>
              {node}
            </ToastProvider>
          </TooltipPrimitive.Provider>
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const mockHub = {
  id: 42,
  name: 'Test Hub',
  organization_name: 'Test Org',
  plan: 'premium',
  trial_active: false,
  trial_expired: false,
  trial_ends_at: null,
  trial_emails_enabled: false,
  created_at: '2024-01-01T00:00:00Z',
  users_count: 5,
  unconfirmed_editors_count: 0,
  unapproved_editors_count: 0,
  pending_invitations_count: 0,
  expired_invitations_count: 0,
  active_external_users_count: 10,
  max_messages: null,
  sources_count: 3,
  document_errors_count: 0,
  max_sources: null,
  documents_count: 20,
  max_documents: null,
  last_document_added_at: new Date().toISOString(),
  last_internal_conversation_at: new Date().toISOString(),
  last_external_conversation_at: new Date().toISOString(),
  custom_limits: null,
  whatsapp_phone: null,
  telegram_username: null,
  signal_phone: null,
};

const hubsQuery = (hubs: unknown[]) => ({ data: hubs, isPending: false, error: null, status: 'success' }) as UseQueryResult<unknown, unknown>;

describe('Hubs', () => {
  it('renders hub name as a link to the hub detail page', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub]));

    renderWithProviders(<Hubs />);

    const link = screen.getByRole('link', { name: 'Test Hub' });
    expect(link).toHaveAttribute('href', '/platform-admin/hubs/42');
  });

  it('shows the number of active hubs in the title', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub, { ...mockHub, id: 43 }]));

    renderWithProviders(<Hubs />);

    expect(screen.getByRole('heading', { level: 1, name: 'Active hubs (2)' })).toBeInTheDocument();
  });

  it('shows pending invitations beside a hub’s users count', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([{ ...mockHub, pending_invitations_count: 2 }]));

    renderWithProviders(<Hubs />);

    expect(screen.getByRole('cell', { name: '5 · 2 invited' })).toBeInTheDocument();
  });

  it('renders status filter pills with counts', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub]));

    renderWithProviders(<Hubs />);

    expect(screen.getByRole('radio', { name: /all \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /all good/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /worth checking/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /look into this/i })).toBeInTheDocument();
  });

  it('filters hubs by "look into this" status and shows empty state when none match', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub]));

    renderWithProviders(<Hubs />);

    fireEvent.click(screen.getByRole('radio', { name: /look into this/i }));

    expect(screen.queryByRole('link', { name: 'Test Hub' })).not.toBeInTheDocument();
    expect(screen.getByText('No hubs match this filter')).toBeInTheDocument();
  });

  it('restores all hubs when clicking the All pill after filtering by status', () => {
    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub]));

    renderWithProviders(<Hubs />);

    fireEvent.click(screen.getByRole('radio', { name: /look into this/i }));
    fireEvent.click(screen.getByRole('radio', { name: /^all \(/i }));

    expect(screen.getByRole('link', { name: 'Test Hub' })).toBeInTheDocument();
  });

  it('filters hubs by search term matching name or organization', () => {
    const otherHub = { ...mockHub, id: 55, name: 'Acme Hub', organization_name: 'Acme Corp' };

    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub, otherHub]));

    renderWithProviders(<Hubs />);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Find hubs' }), { target: { value: 'acme' } });

    expect(screen.queryByRole('link', { name: 'Test Hub' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme Hub' })).toBeInTheDocument();
  });

  it('composes search with status pill filter', () => {
    // Acme Green: matches 'acme' search AND 'all good' status filter — should be visible
    const acmeGreenHub = { ...mockHub, id: 77, name: 'Acme Hub', organization_name: 'Acme Corp' };
    // Acme Pink: matches 'acme' search but NOT 'all good' — excluded by status filter
    const acmePinkHub = { ...mockHub, id: 88, name: 'Acme Pink', organization_name: 'Acme Corp', sources_count: 0 };

    vi.mocked(useQuery).mockReturnValue(hubsQuery([mockHub, acmeGreenHub, acmePinkHub]));

    renderWithProviders(<Hubs />);

    fireEvent.click(screen.getByRole('radio', { name: /all good/i }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find hubs' }), { target: { value: 'acme' } });

    expect(screen.queryByRole('link', { name: 'Acme Pink' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme Hub' })).toBeInTheDocument();
  });

  it('sorts hubs by a column from its header, keeping the filters', () => {
    const few = { ...mockHub, id: 1, name: 'Few Hub', documents_count: 2, active_external_users_count: 4, created_at: '2024-03-01T00:00:00Z' };
    const many = { ...mockHub, id: 2, name: 'Many Hub', documents_count: 90, active_external_users_count: 0, created_at: '2024-02-01T00:00:00Z' };
    // Its end-user count is hidden during the trial, so it doesn't sort among the hubs with none
    const trial = { ...mockHub, id: 3, name: 'Trial Hub', documents_count: 40, trial_active: true, active_external_users_count: 0, created_at: '2024-01-01T00:00:00Z' };
    vi.mocked(useQuery).mockReturnValue(hubsQuery([trial, many, few]));
    const hubNames = () => screen.getAllByRole('link', { name: / Hub$/ }).map(link => link.textContent);
    const sortBy = (column: RegExp) => fireEvent.click(within(screen.getByRole('columnheader', { name: column })).getByRole('button', { name: 'Sort by this column' }));

    renderWithProviders(<Hubs />);

    expect(hubNames()).toEqual(['Few Hub', 'Many Hub', 'Trial Hub']);

    sortBy(/^Documents/);
    expect(hubNames()).toEqual(['Many Hub', 'Trial Hub', 'Few Hub']);

    sortBy(/^Active end-users/);
    expect(hubNames()).toEqual(['Few Hub', 'Many Hub', 'Trial Hub']);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Find hubs' }), { target: { value: 'm' } });
    expect(hubNames()).toEqual(['Many Hub']);
  });
});
