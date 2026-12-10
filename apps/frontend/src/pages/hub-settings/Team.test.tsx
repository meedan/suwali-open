import { Toast as ToastPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import type { HubMembership } from '@customTypes/hub-membership';
import type { HubInvitation } from '@customTypes/invitation';
import type { User } from '@customTypes/user';

import {
  approveMembership,
  fetchHubEditors,
  fetchHubInvitations,
  inviteToHub,
  removeHubInvitation,
  resendHubInvitation,
} from '@services/HubService';

import { ToastProvider } from '@hooks/useToast';

import Team from './Team';

const capabilities = vi.hoisted(() => ({ canInvite: true }));

vi.mock('@root/SessionContext', () => ({ useSession: () => ({ currentHubId: () => 1, user: { id: 1 } }) }));
vi.mock('@hooks/useCapabilities', () => ({
  useCan: (action: string) => ({ allowed: action === 'INVITE_MEMBERS' ? capabilities.canInvite : true }),
}));
vi.mock('@components/Can', () => ({
  Can: ({ action, children }: { action: string; children: React.ReactNode }) => (
    action === 'INVITE_MEMBERS' && !capabilities.canInvite ? null : <>{children}</>
  ),
}));
vi.mock('@services/HubService', () => ({
  approveMembership: vi.fn(),
  fetchHubEditors: vi.fn(),
  fetchHubInvitations: vi.fn(),
  inviteToHub: vi.fn(),
  removeEditor: vi.fn(),
  removeHubInvitation: vi.fn(),
  resendHubInvitation: vi.fn(),
  updateMembershipRole: vi.fn(),
}));

const membership = (id: number, overrides: Partial<HubMembership> = {}, user: Partial<User> = {}): HubMembership => ({
  id,
  hub_id: 1,
  user_id: id,
  role: 'editor',
  approved: true,
  user: { id, name: `Person ${id}`, email: `person${id}@example.com`, confirmed: true, profile_picture_url: null, ...user } as User,
  ...overrides,
});

const pending = (overrides: Partial<HubInvitation> = {}): HubInvitation => ({
  id: 1,
  email: 'pending@example.com',
  role: 'editor',
  invited_by: { id: 2, name: 'Ada', email: 'ada@example.com' },
  expires_at: '2026-12-11T00:00:00Z',
  expired: false,
  created_at: '2026-11-27T00:00:00Z',
  ...overrides,
});

const renderTeam = () => render(
  <IntlProvider locale="en" messages={{}}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipPrimitive.Provider>
        <ToastPrimitive.Provider>
          <ToastProvider>
            <Team />
          </ToastProvider>
          <ToastPrimitive.Viewport />
        </ToastPrimitive.Provider>
      </TooltipPrimitive.Provider>
    </QueryClientProvider>
  </IntlProvider>
);

const groupChoice = (name: RegExp) => screen.findByRole('radio', { name });
const row = async (text: string) => (await screen.findByText(text)).closest('li') as HTMLElement;

describe('Team', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    capabilities.canInvite = true;
    vi.mocked(fetchHubEditors).mockResolvedValue([membership(1), membership(2)]);
    vi.mocked(fetchHubInvitations).mockResolvedValue([]);
  });

  describe('grouping people', () => {
    it('opens on members, offering the empty groups too, when there is nobody else', async () => {
      renderTeam();

      expect(await groupChoice(/Members \(2\)/)).toBeChecked();
      expect(await row('Person 2')).toHaveTextContent('Confirmed account');

      fireEvent.click(await groupChoice(/Requests \(0\)/));
      expect(await screen.findByText('No one is waiting for approval')).toBeInTheDocument();

      fireEvent.click(await groupChoice(/Invitations \(0\)/));
      expect(await screen.findByText('No pending invitations')).toBeInTheDocument();
    });

    it('opens on requests to join when someone is waiting for approval', async () => {
      vi.mocked(fetchHubEditors).mockResolvedValue([membership(1), membership(3, { approved: false })]);

      renderTeam();

      expect(await groupChoice(/Requests \(1\)/)).toBeChecked();
      expect(await row('Person 3')).toHaveTextContent('Awaiting account approval');
      expect(screen.queryByText('Person 1')).not.toBeInTheDocument();
    });

    it('asks to remove a request to join, not a member', async () => {
      vi.mocked(fetchHubEditors).mockResolvedValue([membership(1), membership(3, { approved: false })]);

      renderTeam();

      fireEvent.click(within(await row('Person 3')).getByRole('button', { name: 'Remove' }));

      const dialog = await screen.findByRole('dialog', { name: /Remove request\?/ });
      expect(dialog).toHaveTextContent('The request from Person 3 to join this organization will be removed.');
      expect(within(dialog).getByRole('button', { name: 'Remove request' })).toBeInTheDocument();
    });

    it('opens on members when there are only invitations besides them', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending()]);

      renderTeam();

      expect(await groupChoice(/Members \(2\)/)).toBeChecked();
      expect(await groupChoice(/Invitations \(1\)/)).not.toBeChecked();
    });

    it('switches to the chosen group', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending()]);

      renderTeam();

      fireEvent.click(await groupChoice(/Invitations \(1\)/));

      expect(await row('pending@example.com')).toHaveTextContent(/Role: Editor.*Link expires: Dec 11, 2026/);
      expect(screen.queryByText('Person 2')).not.toBeInTheDocument();
    });

    it('stays on requests, saying it is empty, once the last one is approved', async () => {
      vi.mocked(fetchHubEditors)
        .mockResolvedValueOnce([membership(1), membership(3, { approved: false })])
        .mockResolvedValue([membership(1), membership(3)]);
      vi.mocked(approveMembership).mockResolvedValue(membership(3));

      renderTeam();

      fireEvent.click(within(await row('Person 3')).getByRole('button', { name: 'Approve account' }));

      expect(await screen.findByText('No one is waiting for approval')).toBeInTheDocument();
      expect(await groupChoice(/Requests \(0\)/)).toBeChecked();
      expect(approveMembership).toHaveBeenCalledWith(1, 3);
    });

    it('leaves invitations out for people who can’t invite', async () => {
      capabilities.canInvite = false;

      renderTeam();

      expect(await groupChoice(/Members \(2\)/)).toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: /Invitations/ })).not.toBeInTheDocument();
      expect(fetchHubInvitations).not.toHaveBeenCalled();
      expect(screen.queryByRole('heading', { name: 'Invite people' })).not.toBeInTheDocument();
    });
  });

  describe('inviting someone', () => {
    it('emails an invitation with the chosen role and clears the field', async () => {
      vi.mocked(inviteToHub).mockResolvedValue(pending({ email: 'new@example.com' }));

      renderTeam();

      const emailInput = screen.getByRole('textbox', { name: 'Email address' });
      expect(screen.getByRole('button', { name: 'Send invitation' })).toBeDisabled();
      fireEvent.change(emailInput, { target: { value: ' new@example.com ' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

      expect(await screen.findByText('Invitation sent to new@example.com')).toBeInTheDocument();
      expect(inviteToHub).toHaveBeenCalledWith(1, 'new@example.com', 'editor');
      expect(emailInput).toHaveValue('');
    });

    it('keeps the email and shows the server’s reason when inviting fails', async () => {
      vi.mocked(inviteToHub).mockRejectedValue(new Error('This person is already a member of the hub.'));

      renderTeam();

      fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'member@example.com' } });
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Email address' }), { key: 'Enter' });

      expect(await screen.findByText('This person is already a member of the hub.')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('member@example.com');
    });
  });

  describe('pending invitations', () => {
    const openInvitations = async () => fireEvent.click(await groupChoice(/Invitations/));

    it('flags an expired link', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending({ role: 'admin', expired: true })]);

      renderTeam();
      await openInvitations();

      expect(await row('pending@example.com')).toHaveTextContent(/Role: Admin.*Link expired: Dec 11, 2026/);
    });

    it('asks before replacing a link that still works, then sends a new one', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending()]);
      vi.mocked(resendHubInvitation).mockResolvedValue(pending());

      renderTeam();
      await openInvitations();

      fireEvent.click(within(await row('pending@example.com')).getByRole('button', { name: 'Send new link' }));
      const dialog = await screen.findByRole('dialog', { name: /Send a new link\?/ });
      expect(resendHubInvitation).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Send new link' }));

      expect(await screen.findByText('New invitation link sent to pending@example.com')).toBeInTheDocument();
      expect(resendHubInvitation).toHaveBeenCalledWith(1, 1);
    });

    it('sends a new link for an expired invitation without asking', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending({ expired: true })]);
      vi.mocked(resendHubInvitation).mockResolvedValue(pending());

      renderTeam();
      await openInvitations();

      fireEvent.click(within(await row('pending@example.com')).getByRole('button', { name: 'Send new link' }));

      expect(await screen.findByText('New invitation link sent to pending@example.com')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('sends one new link when an expired invitation’s button is clicked twice', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending({ expired: true })]);
      vi.mocked(resendHubInvitation).mockResolvedValue(pending());

      renderTeam();
      await openInvitations();

      const button = within(await row('pending@example.com')).getByRole('button', { name: 'Send new link' });
      fireEvent.click(button);
      fireEvent.click(button);

      expect(await screen.findByText('New invitation link sent to pending@example.com')).toBeInTheDocument();
      expect(resendHubInvitation).toHaveBeenCalledTimes(1);
    });

    it('asks before removing an invitation', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending()]);
      vi.mocked(removeHubInvitation).mockResolvedValue();

      renderTeam();
      await openInvitations();

      fireEvent.click(within(await row('pending@example.com')).getByRole('button', { name: 'Remove' }));
      const dialog = await screen.findByRole('dialog', { name: /Remove invitation\?/ });
      expect(removeHubInvitation).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Remove invitation' }));

      expect(await screen.findByText('Invitation removed')).toBeInTheDocument();
      expect(removeHubInvitation).toHaveBeenCalledWith(1, 1);
    });

    it('keeps the invitation when removing is canceled', async () => {
      vi.mocked(fetchHubInvitations).mockResolvedValue([pending()]);

      renderTeam();
      await openInvitations();

      fireEvent.click(within(await row('pending@example.com')).getByRole('button', { name: 'Remove' }));
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(removeHubInvitation).not.toHaveBeenCalled();
    });
  });
});
