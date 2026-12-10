import { Toast as ToastPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { InvitationDetails } from '@customTypes/invitation';
import type { User } from '@customTypes/user';

import { login, signup } from '@services/AuthService';
import { acceptInvitation, lookupInvitation } from '@services/InvitationsService';

import { HttpError } from '@root/NetworkLayer';

import { ToastProvider } from '@hooks/useToast';

import AcceptInvitation from './AcceptInvitation';

const session = vi.hoisted(() => {
  const state = {
    user: null as User | null,
    isLoggedIn: () => Boolean(state.user),
    setUser: (() => {}) as (user: User) => void,
  };
  return state;
});

vi.mock('@root/SessionContext', () => ({ useSession: () => session }));
vi.mock('@services/AuthService', () => ({ login: vi.fn(), logout: vi.fn(), signup: vi.fn() }));
vi.mock('@services/InvitationsService', () => ({ acceptInvitation: vi.fn(), lookupInvitation: vi.fn() }));

const invitation: InvitationDetails = {
  email: 'person@example.com',
  role: 'admin',
  expires_at: '2026-12-11T00:00:00Z',
  hub: { id: 7, name: 'Newsroom', profile_picture_url: '' },
  invited_by_name: 'Ada',
  invited_by_email: 'ada@example.com',
  account_exists: false,
};

const user = (overrides: Partial<User> = {}) => ({ id: 1, email: 'person@example.com', ...overrides }) as User;

const HubDashboard = () => <p>Hub {useParams().hubId} dashboard</p>;

const renderPage = (url = '/invite?token=abc') => render(
  <MemoryRouter initialEntries={[url]}>
    <IntlProvider locale="en" messages={{}}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastPrimitive.Provider>
          <ToastProvider>
            <Routes>
              <Route path="/invite" element={<AcceptInvitation />} />
              <Route path="/hub/:hubId/dashboard" element={<HubDashboard />} />
            </Routes>
          </ToastProvider>
          <ToastPrimitive.Viewport />
        </ToastPrimitive.Provider>
      </QueryClientProvider>
    </IntlProvider>
  </MemoryRouter>
);

describe('AcceptInvitation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    session.user = null;
    session.setUser = vi.fn();
  });

  it('says a link without a token can’t be used, without asking the server', () => {
    renderPage('/invite');

    expect(screen.getByRole('heading', { name: 'This invitation can’t be used' })).toBeInTheDocument();
    expect(lookupInvitation).not.toHaveBeenCalled();
  });

  it('says an unknown or expired invitation can’t be used', async () => {
    vi.mocked(lookupInvitation).mockRejectedValue(new HttpError(404, { errors: ['Not found'] }, new Headers()));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'This invitation can’t be used' })).toBeInTheDocument();
  });

  it('offers to try again when the invitation couldn’t be loaded for another reason', async () => {
    vi.mocked(lookupInvitation).mockRejectedValueOnce(new HttpError(502, null, new Headers()));
    vi.mocked(lookupInvitation).mockResolvedValueOnce(invitation);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'We couldn’t load this invitation' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'Create account and join' })).toBeInTheDocument();
  });

  it('says which hub the invitation is for, who sent it, and the role', async () => {
    vi.mocked(lookupInvitation).mockResolvedValue(invitation);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Join Newsroom on Suwali' })).toBeInTheDocument();
    const inviter = screen.getByText('Ada');
    expect(inviter.tagName).toBe('STRONG');
    expect(inviter.closest('p')).toHaveTextContent('Ada (ada@example.com) invited you to join as an admin.');
    expect(lookupInvitation).toHaveBeenCalledWith('abc');
  });

  it('shows the hub’s picture when its admins uploaded one', async () => {
    vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, hub: { ...invitation.hub, name: 'Newsroom', profile_picture_url: 'https://cms.example.org/newsroom.png' } });

    renderPage();

    expect(await screen.findByTitle('Newsroom')).toBeInTheDocument();
  });

  it('leaves out the hub’s picture when it has none', async () => {
    vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, hub: { ...invitation.hub, name: 'Newsroom', profile_picture_url: null } });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Join Newsroom on Suwali' })).toBeInTheDocument();
    expect(screen.queryByTitle('Newsroom')).not.toBeInTheDocument();
  });

  it('names the inviter by email address when they have no name', async () => {
    vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, invited_by_name: null, role: 'editor' });

    renderPage();

    const inviter = await screen.findByText('ada@example.com');
    expect(inviter.closest('strong')).not.toBeNull();
    expect(inviter.closest('p')).toHaveTextContent('ada@example.com invited you to join as an editor.');
  });

  it('leaves the inviter out once their account is gone', async () => {
    vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, invited_by_name: null, invited_by_email: null });

    renderPage();

    expect(await screen.findByText('You’ve been invited to join as an admin.')).toBeInTheDocument();
  });

  describe('signed out, without an account', () => {
    it('creates the invited account after the terms are accepted, then opens its hub', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue(invitation);
      vi.mocked(signup).mockResolvedValue({});
      const newUser = user({ hubs: [{ id: 7, hub_membership: { approved: true } }] as User['hubs'] });
      vi.mocked(login).mockResolvedValue({ user: newUser });

      renderPage();

      expect(await screen.findByRole('textbox', { name: 'Email address' })).toHaveValue('person@example.com');
      expect(screen.getByRole('textbox', { name: 'Email address' })).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Create your password'), { target: { value: 'Password1!' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account and join' }));
      expect(signup).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'I accept' }));

      expect(await screen.findByText('Hub 7 dashboard')).toBeInTheDocument();
      expect(signup).toHaveBeenCalledWith('person@example.com', 'Password1!', 'abc');
      expect(login).toHaveBeenCalledWith('person@example.com', 'Password1!');
      expect(session.setUser).toHaveBeenCalledWith(newUser);
    });

    it('opens the invited hub, even when the account was already approved in another one', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue(invitation);
      vi.mocked(signup).mockResolvedValue({});
      const hubs = [{ id: 3, hub_membership: { approved: true } }, { id: 7, hub_membership: { approved: true } }];
      vi.mocked(login).mockResolvedValue({ user: user({ hubs: hubs as User['hubs'] }) });

      renderPage();

      fireEvent.change(await screen.findByLabelText('Create your password'), { target: { value: 'Password1!' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account and join' }));
      fireEvent.click(screen.getByRole('button', { name: 'I accept' }));

      expect(await screen.findByText('Hub 7 dashboard')).toBeInTheDocument();
    });

    it('shows why the account couldn’t be created', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue(invitation);
      vi.mocked(signup).mockRejectedValue(new Error('This invitation can’t be used.'));

      renderPage();

      fireEvent.change(await screen.findByLabelText('Create your password'), { target: { value: 'Password1!' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account and join' }));
      fireEvent.click(screen.getByRole('button', { name: 'I accept' }));

      expect(await screen.findByText('This invitation can’t be used.')).toBeInTheDocument();
      expect(login).not.toHaveBeenCalled();
    });
  });

  describe('signed out, with an account', () => {
    it('signs in to the invited account and accepts, then opens the hub', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });
      vi.mocked(login).mockResolvedValue({ user: user() });
      const joinedUser = user({ name: 'Joined' });
      vi.mocked(acceptInvitation).mockResolvedValue({ hub_membership: { hub_id: 7 }, user: joinedUser });

      renderPage();

      fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'secret' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in and join' }));

      expect(await screen.findByText('Hub 7 dashboard')).toBeInTheDocument();
      expect(login).toHaveBeenCalledWith('person@example.com', 'secret');
      expect(acceptInvitation).toHaveBeenCalledWith('abc');
      expect(session.setUser).toHaveBeenCalledWith(joinedUser);
    });

    it('signs in and accepts once when Enter is pressed twice', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });
      vi.mocked(login).mockResolvedValue({ user: user() });
      vi.mocked(acceptInvitation).mockResolvedValue({ hub_membership: { hub_id: 7 }, user: user() });

      renderPage();

      const password = await screen.findByLabelText('Password');
      fireEvent.change(password, { target: { value: 'secret' } });
      fireEvent.keyDown(password, { key: 'Enter' });
      fireEvent.keyDown(password, { key: 'Enter' });

      expect(await screen.findByText('Hub 7 dashboard')).toBeInTheDocument();
      expect(login).toHaveBeenCalledTimes(1);
      expect(acceptInvitation).toHaveBeenCalledTimes(1);
    });

    it('stays put and says why when signing in fails', async () => {
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });
      vi.mocked(login).mockRejectedValue(new Error('Invalid email or password.'));

      renderPage();

      fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'wrong' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in and join' }));

      expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
      expect(acceptInvitation).not.toHaveBeenCalled();
    });
  });

  describe('signed in', () => {
    it('accepts for the invited account, whatever the case of its email', async () => {
      session.user = user({ email: 'Person@Example.com' });
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });
      vi.mocked(acceptInvitation).mockResolvedValue({ hub_membership: { hub_id: 7 }, user: session.user });

      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));

      expect(await screen.findByText('Hub 7 dashboard')).toBeInTheDocument();
      expect(acceptInvitation).toHaveBeenCalledWith('abc');
    });

    it('says why accepting failed', async () => {
      session.user = user();
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });
      vi.mocked(acceptInvitation).mockRejectedValue(new Error('This invitation can’t be used.'));

      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));

      expect(await screen.findByText('This invitation can’t be used.')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Accept invitation' })).toBeEnabled());
    });

    it('offers to sign out of another account instead of accepting', async () => {
      session.user = user({ email: 'other@example.com' });
      vi.mocked(lookupInvitation).mockResolvedValue({ ...invitation, account_exists: true });

      renderPage();

      expect(await screen.findByText(/This invitation is for/)).toHaveTextContent(
        'This invitation is for person@example.com, but you’re signed in as other@example.com.'
      );
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
    });
  });
});
