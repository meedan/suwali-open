import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import {
  type AdminHub,
  type AttentionUser,
  fetchAdminHubs,
  fetchAdminMessageReportsByHub,
  fetchInactiveUsers,
  fetchUnconfirmedUsers,
  fetchUsersPendingApproval,
  fetchUsersWithNoHub,
} from '@services/AdminService';

import NeedsAttention from './NeedsAttention';

vi.mock('@services/AdminService');

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const buildAdminHub = (overrides: Partial<AdminHub>): AdminHub => ({
  id: 1,
  name: 'Hub',
  organization_name: null,
  plan: 'standard',
  trial_active: false,
  trial_expired: false,
  trial_ends_at: null,
  created_at: '2026-01-01T00:00:00Z',
  users_count: 1,
  unconfirmed_editors_count: 0,
  unapproved_editors_count: 0,
  pending_invitations_count: 0,
  expired_invitations_count: 0,
  active_external_users_count: 1,
  max_messages: null,
  sources_count: 1,
  document_errors_count: 0,
  max_sources: null,
  documents_count: 1,
  last_document_added_at: null,
  max_documents: null,
  last_internal_conversation_at: null,
  last_external_conversation_at: null,
  trial_emails_enabled: false,
  deletion_requested_at: null,
  trial_deletion_due_at: null,
  custom_limits: null,
  whatsapp_phone: null,
  telegram_username: null,
  signal_phone: null,
  ...overrides,
});

const person = (id: number, email: string, hubName: string | null = null): AttentionUser => ({
  id, email, hub_name: hubName, hub_id: hubName ? 9 : null, created_at: '2026-01-01T00:00:00Z', requested_at: null, last_login_at: null, last_active_at: null,
});

const mockData = ({ hubs = [] as AdminHub[], pending = [] as AttentionUser[], reportsByHub = [] as { hub_id: number; hub_name: string; count: number }[] } = {}) => {
  vi.mocked(fetchAdminHubs).mockResolvedValue(hubs);
  vi.mocked(fetchUsersPendingApproval).mockResolvedValue(pending);
  vi.mocked(fetchUnconfirmedUsers).mockResolvedValue([]);
  vi.mocked(fetchUsersWithNoHub).mockResolvedValue([]);
  vi.mocked(fetchInactiveUsers).mockResolvedValue({ threshold_days: 30, users: [] });
  vi.mocked(fetchAdminMessageReportsByHub).mockResolvedValue(reportsByHub);
};

const renderNeedsAttention = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <IntlProvider locale="en" messages={{}}>
          <NeedsAttention />
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const signal = (name: RegExp) => screen.getByRole('heading', { name }).closest('li')!;

describe('NeedsAttention', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('splits the signals into hubs and users, most urgent first, naming who is behind each', async () => {
    mockData({
      pending: [person(3, 'ana@example.com', 'Hub A')],
      hubs: [
        buildAdminHub({ id: 1, name: 'Ending soon', plan: 'free', trial_active: true, trial_ends_at: daysFromNow(3) }),
        buildAdminHub({ id: 2, name: 'Expired', plan: 'free', trial_expired: true, trial_ends_at: daysFromNow(-5), trial_deletion_due_at: daysFromNow(25), sources_count: 0 }),
        buildAdminHub({ id: 4, name: 'Broken docs', document_errors_count: 3 }),
        buildAdminHub({ id: 5, name: 'Leaving', deletion_requested_at: daysFromNow(-1), document_errors_count: 2 }),
        buildAdminHub({ id: 6, name: 'Empty', sources_count: 0 }),
      ],
      reportsByHub: [{ hub_id: 4, hub_name: 'Broken docs', count: 2 }],
    });

    renderNeedsAttention();

    await screen.findByRole('heading', { name: 'Pending hub approval (1)' });
    const headings = (sectionTitle: string) =>
      within(screen.getByRole('heading', { name: sectionTitle, level: 2 }).closest('section')!)
        .getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    expect(headings('Hubs needing attention')).toEqual([
      'Trials ending within 7 days (1)',
      'Expired trials awaiting deletion (1)',
      'Hubs with no data sources (1)',
      'Hubs with document errors (1)',
      'Hubs scheduled for deletion (1)',
      'Message reports in the past 7 days (2)',
    ]);
    expect(headings('Users needing attention')).toEqual([
      'Pending hub approval (1)',
      'Unconfirmed accounts (0)',
      'Not a member of any hub (0)',
      'Inactive editors (0)',
    ]);

    expect(within(signal(/Pending hub approval/)).getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', '/platform-admin/users/3');
    expect(within(signal(/Pending hub approval/)).getByRole('link', { name: 'Users needing attention' })).toHaveAttribute('href', '/platform-admin/attention#pending-approval');
    expect(within(signal(/Trials ending/)).getByRole('link', { name: 'Ending soon' })).toHaveAttribute('href', '/platform-admin/hubs/1');
    expect(within(signal(/Message reports/)).getByText(/2 reports/)).toBeInTheDocument();
    expect(within(signal(/Message reports/)).getByRole('link', { name: 'Message reports' })).toHaveAttribute('href', '/platform-admin/message-reports');
    // A hub being deleted shows only under its deletion, not under errors or missing sources
    expect(within(signal(/document errors/)).queryByText('Leaving')).not.toBeInTheDocument();
    expect(within(signal(/no data sources/)).getAllByRole('link').map(link => link.textContent)).toEqual(['Empty']);
  });

  it('keeps each signal closed until it is opened', async () => {
    mockData({ pending: [person(3, 'ana@example.com')] });

    renderNeedsAttention();

    const details = (await screen.findByRole('heading', { name: 'Pending hub approval (1)' })).closest('details')!;
    expect(details).not.toHaveAttribute('open');

    fireEvent.click(within(details).getByText('Pending hub approval (1)'));

    expect(details).toHaveAttribute('open');
  });

  it('asks only for message reports from the past week', async () => {
    mockData();

    renderNeedsAttention();

    await screen.findByRole('heading', { name: 'Pending hub approval (0)' });
    const { since } = vi.mocked(fetchAdminMessageReportsByHub).mock.calls[0][0];
    expect(Date.now() - new Date(since).getTime()).toBeCloseTo(7 * DAY, -4);
  });

  it('still lists the checks that found nothing, without anything to open', async () => {
    mockData();

    renderNeedsAttention();

    const clear = (await screen.findByRole('heading', { name: 'Hubs with document errors (0)' })).closest('li')!;
    expect(clear.querySelector('details')).toBeNull();
    expect(within(clear).queryByRole('link')).not.toBeInTheDocument();
  });

  it('leaves out the checks whose data failed to load rather than showing them as clear', async () => {
    mockData();
    vi.mocked(fetchUsersPendingApproval).mockRejectedValue(new Error('boom'));

    renderNeedsAttention();

    expect(await screen.findByText('We couldn’t load some of these checks.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Pending hub approval/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Unconfirmed accounts (0)' })).toBeInTheDocument();
  });
});
