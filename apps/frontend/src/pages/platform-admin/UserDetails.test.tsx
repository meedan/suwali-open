import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { type AdminUserDetail, fetchAdminUserActivity, fetchAdminUserDetail } from '@services/AdminService';

import { HttpError } from '@root/NetworkLayer';
import SuwaliErrorBoundary from '@root/SuwaliErrorBoundary';

import { ToastProvider } from '@hooks/useToast';

import UserDetails from './UserDetails';

vi.mock('@services/AdminService');

const renderUserDetails = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/platform-admin/users/7']}>
        <IntlProvider locale="en" messages={{}}>
          <TooltipPrimitive.Provider>
            <ToastProvider>
              <SuwaliErrorBoundary>
                <Routes>
                  <Route path="/platform-admin/users/:userId" element={<UserDetails />} />
                </Routes>
              </SuwaliErrorBoundary>
            </ToastProvider>
          </TooltipPrimitive.Provider>
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const user: AdminUserDetail = {
  id: 7,
  name: 'Ana Silva',
  email: 'ana@example.com',
  profile_picture_url: null,
  created_at: '2026-11-01T00:00:00Z',
  confirmed: true,
  confirmation_sent_at: null,
  unconfirmed_email: null,
  locked_until: null,
  failed_attempts: 0,
  last_login_at: '2026-11-20T00:00:00Z',
  last_active_at: null,
  password_changed_at: null,
  super_admin: false,
  admin_write_access: false,
  milestones: {
    invited_at: null,
    account_created_at: '2026-11-01T00:00:00Z',
    email_confirmed_at: '2026-11-01T00:05:00Z',
    joined_hub_at: null,
    asked_chatbot_at: null,
  },
  memberships: [],
  invitations: [],
};

const invitation = { email: 'ana@example.com', role: 'editor' as const, invited_by: { id: 2, name: 'Bo', email: 'bo@example.com' }, created_at: '2026-11-02T00:00:00Z', hub: { id: 4, name: 'Invited hub' } };

describe('UserDetails', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('links up to the users page', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue(user);

    renderUserDetails();

    expect(await screen.findByRole('link', { name: 'Users' })).toHaveAttribute('href', '/platform-admin/users');
  });

  it('shows the account, its hubs, and every invitation sent to its email', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue({
      ...user,
      confirmed: false,
      milestones: { ...user.milestones, email_confirmed_at: null },
      confirmation_sent_at: '2026-11-01T00:00:00Z',
      unconfirmed_email: 'ana@new.example.com',
      locked_until: '2026-12-02T10:10:00Z',
      failed_attempts: 10,
      memberships: [
        { id: 1, hub: { id: 4, name: 'Invited hub', deletion_requested_at: null }, role: 'editor', approved: true, joined_via_invitation: true, created_at: '2026-11-03T00:00:00Z' },
        { id: 2, hub: { id: 5, name: 'Requested hub', deletion_requested_at: '2026-11-30T00:00:00Z' }, role: 'admin', approved: false, joined_via_invitation: false, created_at: '2026-11-04T00:00:00Z' },
      ],
      invitations: [
        { ...invitation, id: 1, expires_at: '2026-11-16T00:00:00Z', expired: false, accepted_at: '2026-11-03T00:00:00Z' },
        { ...invitation, id: 2, hub: { id: 6, name: 'Pending hub' }, expires_at: '2099-01-01T00:00:00Z', expired: false, accepted_at: null },
        { ...invitation, id: 3, hub: { id: 8, name: 'Expired hub' }, expires_at: '2026-11-10T00:00:00Z', expired: true, accepted_at: null },
      ],
    });

    renderUserDetails();

    expect(await screen.findByRole('heading', { name: 'Ana Silva', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Awaiting confirmation, email sent/)).toBeInTheDocument();
    expect(screen.getByText('ana@new.example.com')).toBeInTheDocument();
    expect(screen.getByText(/^10 failed attempts since the last successful sign-in, locked until/)).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Hubs (2)' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Invited hub Editor Approved .*Invitation/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Requested hub Deletion scheduled Admin Awaiting account approval/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Requested hub' })).toHaveAttribute('href', '/platform-admin/hubs/5');

    expect(screen.getByRole('heading', { name: 'Invitations (3)' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Invited hub .*Accepted:/ })).toBeInTheDocument();
    const pendingRow = screen.getByRole('row', { name: /Pending hub .*Pending, link expires:/ });
    expect(within(pendingRow).getByRole('link', { name: 'Bo' })).toHaveAttribute('href', '/platform-admin/users/2');
    expect(screen.getByRole('row', { name: /Expired hub .*Expired:/ })).toBeInTheDocument();
    // One per hub membership and one per invitation
    expect(screen.getAllByRole('button', { name: 'Enter hub' })).toHaveLength(5);
  });

  it('fetches the activity timeline only once it is first opened', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue(user);
    vi.mocked(fetchAdminUserActivity).mockResolvedValue([
      { type: 'account_created', at: '2026-11-01T00:00:00Z', actor_id: null, actor_email: null, detail: null, hub: null },
    ]);

    renderUserDetails();

    const summary = await screen.findByRole('heading', { name: 'Activity timeline' });
    expect(fetchAdminUserActivity).not.toHaveBeenCalled();

    fireEvent.click(summary);

    expect(await screen.findByText('Account created')).toBeInTheDocument();
    expect(fetchAdminUserActivity).toHaveBeenCalledWith(7);
  });

  it('leaves out what doesn’t apply to a confirmed, unlocked user with no hubs or invitations', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue(user);

    renderUserDetails();

    expect(await screen.findByRole('heading', { name: 'Ana Silva', level: 1 })).toBeInTheDocument();
    expect(screen.queryByText('Email')).not.toBeInTheDocument();
    expect(screen.queryByText('Sign-in')).not.toBeInTheDocument();
    expect(screen.queryByText('New email awaiting confirmation')).not.toBeInTheDocument();
    expect(screen.queryByText('Platform admin')).not.toBeInTheDocument();
    expect(screen.getByText('Not a member of any hub')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Invitations/ })).not.toBeInTheDocument();
  });

  it('counts milestones from account creation, marking the ones not reached yet', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue({
      ...user,
      milestones: { ...user.milestones, joined_hub_at: '2026-11-04T10:00:00Z' },
    });

    renderUserDetails();

    expect(await screen.findByText('Account created')).toBeInTheDocument();
    expect(screen.queryByText('Invited')).not.toBeInTheDocument();
    expect(screen.getByText('Same day')).toBeInTheDocument();
    expect(screen.getByText('3 days after the account was created')).toBeInTheDocument();
    expect(screen.getAllByText('Not yet')).toHaveLength(1);
  });

  it('counts milestones from the invitation when one brought the user in', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue({
      ...user,
      milestones: { ...user.milestones, invited_at: '2026-10-29T12:00:00Z' },
    });

    renderUserDetails();

    expect(await screen.findByText('Invited')).toBeInTheDocument();
    expect(screen.getAllByText('3 days after the invitation')).toHaveLength(2);
  });

  it('shows failed sign-in attempts without a lock once it has lifted', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue({ ...user, failed_attempts: 1 });

    renderUserDetails();

    expect(await screen.findByText('1 failed attempt since the last successful sign-in')).toBeInTheDocument();
  });

  it('shows platform admin access for a super admin', async () => {
    vi.mocked(fetchAdminUserDetail).mockResolvedValue({ ...user, super_admin: true, admin_write_access: true });

    renderUserDetails();

    expect(await screen.findByText('Write access')).toBeInTheDocument();
  });

  it.each([404, 403])('shows the not available page for a %i', async (status) => {
    // React reports every error a boundary catches to console.error, which the test setup turns into a failure
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchAdminUserDetail).mockRejectedValue(new HttpError(status, {}, new Headers()));

    renderUserDetails();

    expect(await screen.findByText('This content is not available')).toBeInTheDocument();
  });
});
