import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { AdminUserActivityEvent } from '@services/AdminService';

import UserActivityTimeline from './UserActivityTimeline';

const renderWithProviders = (node: React.ReactElement) =>
  render(
    <IntlProvider locale="en" messages={{}}>
      <MemoryRouter>{node}</MemoryRouter>
    </IntlProvider>
  );

describe('UserActivityTimeline', () => {
  it('renders an empty state when there are no events', () => {
    renderWithProviders(<UserActivityTimeline events={[]} />);

    expect(screen.getByText('No recorded activity for this user')).toBeInTheDocument();
  });

  it('labels each event and shows its detail', () => {
    const events: AdminUserActivityEvent[] = [
      { type: 'email_changed', at: '2026-06-01T00:00:00Z', actor_id: null, actor_email: null, detail: 'old@example.com → new@example.com', hub: null },
      { type: 'hub_role_changed', at: '2026-06-02T00:00:00Z', actor_id: null, actor_email: null, detail: 'editor → admin', hub: { id: 4, name: 'Newsroom', deleted: false } },
      { type: 'invitation_cancelled', at: '2026-06-03T00:00:00Z', actor_id: null, actor_email: null, detail: null, hub: { id: 5, name: 'Desk', deleted: false } },
    ];

    renderWithProviders(<UserActivityTimeline events={events} />);

    expect(screen.getByRole('row', { name: /Email changed.*old@example\.com → new@example\.com/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Role changed.*Newsroom.*editor → admin/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Invitation canceled.*Desk/ })).toBeInTheDocument();
  });

  it('links a hub to its page, or to its deleted page once it is gone', () => {
    const events: AdminUserActivityEvent[] = [
      { type: 'hub_joined', at: '2026-06-01T00:00:00Z', actor_id: null, actor_email: null, detail: 'editor', hub: { id: 4, name: 'Newsroom', deleted: false } },
      { type: 'hub_deleted', at: '2026-06-02T00:00:00Z', actor_id: null, actor_email: null, detail: null, hub: { id: 5, name: 'Closed desk', deleted: true } },
      { type: 'hub_membership_removed', at: '2026-06-03T00:00:00Z', actor_id: null, actor_email: null, detail: null, hub: { id: 6, name: null, deleted: true } },
    ];

    renderWithProviders(<UserActivityTimeline events={events} />);

    expect(screen.getByRole('link', { name: 'Newsroom' })).toHaveAttribute('href', '/platform-admin/hubs/4');
    expect(screen.getByRole('link', { name: 'Closed desk' })).toHaveAttribute('href', '/platform-admin/hubs/5/deleted');
    expect(screen.getByRole('link', { name: '#6' })).toHaveAttribute('href', '/platform-admin/hubs/6/deleted');
  });

  it('links the actor to their user page while they still exist', () => {
    const events: AdminUserActivityEvent[] = [
      { type: 'write_access_granted', at: '2026-06-01T00:00:00Z', actor_id: 2, actor_email: 'admin@meedan.com', detail: null, hub: null },
      { type: 'password_changed', at: '2026-06-02T00:00:00Z', actor_id: null, actor_email: 'gone@example.com', detail: null, hub: null },
    ];

    renderWithProviders(<UserActivityTimeline events={events} />);

    expect(screen.getByRole('link', { name: 'admin@meedan.com' })).toHaveAttribute('href', '/platform-admin/users/2');
    expect(screen.getByText('gone@example.com')).not.toHaveAttribute('href');
  });
});
