import { IntlProvider } from 'react-intl';
import { MemoryRouter, Outlet } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { User } from '@customTypes/user';

import { App } from './App';

const user = { id: 1, email: 'former-member@example.org', confirmed: true, hubs: [] } as unknown as User;

// Signed in, with a current hub that never loads, as when the stored hub is one the user was removed from
vi.mock('@root/SessionContext', () => ({
  useSession: () => ({
    user,
    isLoggedIn: () => true,
    currentHub: () => undefined,
    currentHubId: () => 5,
    hubUnavailable: () => false,
    isSuperAdminGuest: () => false,
    restore: () => Promise.resolve(user),
  }),
}));
vi.mock('@hooks/useCapabilities', () => ({ useCapabilities: () => ({ can: () => ({ allowed: false }) }) }));
vi.mock('@hooks/useHubSetupTasks', () => ({ useHubSetupTasks: () => ({ isPending: false }) }));
vi.mock('@hooks/useUserOnboardingTasks', () => ({ useUserOnboardingTasks: () => ({ isPending: false }) }));
vi.mock('@layouts/LoginLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@layouts/InterstitialLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@layouts/MainLayout.tsx', () => ({ default: () => <Outlet /> }));
vi.mock('@components/OnboardingModal.tsx', () => ({ default: () => null }));
vi.mock('@pages/invitation/AcceptInvitation.tsx', () => ({ default: () => <p>Accept invitation page</p> }));
vi.mock('@pages/dashboard/DashboardMain.tsx', () => ({ default: () => <p>Dashboard page</p> }));

const renderAt = (path: string) => render(
  <IntlProvider locale="en">
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </IntlProvider>,
);

describe('App', () => {
  it('opens an invitation while the current hub has not loaded', async () => {
    renderAt('/invite?token=abc');

    expect(await screen.findByText('Accept invitation page')).toBeInTheDocument();
  });

  it('waits for the current hub on other pages', async () => {
    renderAt('/dashboard');

    expect(await screen.findByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument();
  });
});
