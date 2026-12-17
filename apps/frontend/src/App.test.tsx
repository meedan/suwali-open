import { IntlProvider } from 'react-intl';
import { MemoryRouter, Outlet } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { Hub } from '@customTypes/hub';
import type { User } from '@customTypes/user';

import { buildHub } from '@root/test/fixtures/hub';

import { App } from './App';

const formerMember = { id: 1, email: 'former-member@example.org', confirmed: true, hubs: [] } as unknown as User;

const mocks = vi.hoisted(() => ({
  user: null as unknown as User,
  currentHub: undefined as Hub | undefined,
  currentHubId: 5,
  isAdmin: false,
}));

vi.mock('@root/SessionContext', () => ({
  useSession: () => ({
    user: mocks.user,
    isLoggedIn: () => true,
    currentHub: () => mocks.currentHub,
    currentHubId: () => mocks.currentHubId,
    hubUnavailable: () => false,
    isSuperAdminGuest: () => false,
    restore: () => Promise.resolve(mocks.user),
  }),
}));
vi.mock('@hooks/useCapabilities', () => ({ useCapabilities: () => ({ can: () => ({ allowed: mocks.isAdmin }) }) }));
vi.mock('@hooks/useHubSetupTasks', () => ({ useHubSetupTasks: () => ({ isPending: false }) }));
vi.mock('@hooks/useUserOnboardingTasks', () => ({ useUserOnboardingTasks: () => ({ isPending: false }) }));
vi.mock('@layouts/LoginLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@layouts/InterstitialLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@layouts/MainLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@components/OnboardingModal.tsx', () => ({ default: () => null }));
vi.mock('@pages/invitation/AcceptInvitation.tsx', () => ({ default: () => <p>Accept invitation page</p> }));
vi.mock('@pages/dashboard/DashboardMain.tsx', () => ({ default: () => <p>Dashboard page</p> }));
vi.mock('@pages/hub-setup/HubSetup.tsx', () => ({ default: () => <p>Hub setup page</p> }));

const renderAt = (path: string) => render(
  <IntlProvider locale="en">
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </IntlProvider>,
);

describe('App', () => {
  // Signed in, with a current hub that never loads, as when the stored hub is one the user was removed from
  beforeEach(() => {
    mocks.user = formerMember;
    mocks.currentHub = undefined;
    mocks.currentHubId = 5;
    mocks.isAdmin = false;
  });

  it('opens an invitation while the current hub has not loaded', async () => {
    renderAt('/invite?token=abc');

    expect(await screen.findByText('Accept invitation page')).toBeInTheDocument();
  });

  it('waits for the current hub on other pages', async () => {
    renderAt('/dashboard');

    expect(await screen.findByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument();
  });

  describe('an admin of two hubs whose setup is incomplete', () => {
    beforeEach(() => {
      const approved = { hub_membership: { approved: true } };
      mocks.user = { id: 2, confirmed: true, hubs: [{ id: 1, ...approved }, { id: 2, ...approved }] } as unknown as User;
      mocks.currentHub = buildHub({ id: 2 });
      mocks.currentHubId = 2;
      mocks.isAdmin = true;
    });

    afterEach(() => localStorage.clear());

    it('stays on the dashboard when setup was skipped for the current hub', async () => {
      localStorage.setItem('hub_setup_skipped_2', 'true');
      renderAt('/hub/2/dashboard');

      expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    });

    it('goes to setup when setup was skipped only for another hub', async () => {
      localStorage.setItem('hub_setup_skipped_1', 'true');
      renderAt('/hub/2/dashboard');

      expect(await screen.findByText('Hub setup page')).toBeInTheDocument();
    });
  });
});
