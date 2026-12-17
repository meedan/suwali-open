import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Hub as HubType } from '@customTypes/hub';

import { buildHub } from '@root/test/fixtures/hub';

import Hub, { HubList } from './Hub';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setCurrentHubId: vi.fn(() => Promise.resolve()),
  hubs: [] as HubType[],
  currentHubId: 1,
}));

vi.mock('react-router', async (importOriginal) => ({
  ...await importOriginal<typeof import('react-router')>(),
  useNavigate: () => mocks.navigate,
}));
vi.mock('@root/SessionContext', () => ({
  useSession: () => ({
    user: { id: 7, hubs: mocks.hubs },
    currentHubId: () => mocks.currentHubId,
    setCurrentHubId: mocks.setCurrentHubId,
  }),
}));
vi.mock('@services/HubService', () => ({
  fetchHub: (id: number) => Promise.resolve(mocks.hubs.find((h) => h.id === id) ?? buildHub({ id, name: 'Visited hub' })),
}));

const dailyNews = buildHub({ id: 1, name: 'Daily News' });
const worldDesk = buildHub({ id: 2, name: 'World Desk' });

const renderWithProviders = (ui: React.ReactElement) => render(
  <QueryClientProvider client={new QueryClient()}>
    <IntlProvider locale="en">
      <MemoryRouter>
        <TooltipPrimitive.Provider>
          {ui}
        </TooltipPrimitive.Provider>
      </MemoryRouter>
    </IntlProvider>
  </QueryClientProvider>,
);

const renderHub = (props: React.ComponentProps<typeof Hub> = { avatar: true, switchable: true }) => renderWithProviders(<Hub {...props} />);

const openMenu = async () => {
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Switch organization' }), { key: 'Enter' });
  await screen.findByRole('menu');
};

describe('Hub', () => {
  beforeEach(() => {
    mocks.navigate.mockClear();
    mocks.setCurrentHubId.mockClear();
    mocks.hubs = [dailyNews, worldDesk];
    mocks.currentHubId = 1;
  });

  it('links to the dashboard for a member of one hub', async () => {
    mocks.hubs = [dailyNews];
    renderHub();

    expect(await screen.findByRole('link')).toHaveAttribute('href', '/hub/1/dashboard');
    expect(screen.queryByRole('button', { name: 'Switch organization' })).not.toBeInTheDocument();
  });

  it('links to the dashboard when not switchable', async () => {
    renderHub({ avatar: true });

    expect(await screen.findByRole('link')).toHaveAttribute('href', '/hub/1/dashboard');
  });

  it('lists every hub of a member of several, marking the current one', async () => {
    renderHub();
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Daily News' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('menuitem', { name: 'World Desk' })).not.toHaveAttribute('aria-current');
  });

  it('switches to another hub’s dashboard', async () => {
    renderHub();
    await openMenu();

    fireEvent.click(screen.getByRole('menuitem', { name: 'World Desk' }));

    expect(mocks.setCurrentHubId).toHaveBeenCalledWith(2);
    await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/hub/2/dashboard'));
  });

  it('switches hubs with the keyboard', async () => {
    renderHub();
    await openMenu();

    const current = screen.getByRole('menuitem', { name: 'Daily News' });
    await vi.waitFor(() => expect(current).toHaveFocus());

    fireEvent.keyDown(current, { key: 'ArrowDown' });
    const other = screen.getByRole('menuitem', { name: 'World Desk' });
    await vi.waitFor(() => expect(other).toHaveFocus());

    fireEvent.keyDown(other, { key: 'Enter' });
    expect(mocks.setCurrentHubId).toHaveBeenCalledExactlyOnceWith(2);
    await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/hub/2/dashboard'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('goes to the current hub’s dashboard without switching', async () => {
    renderHub();
    await openMenu();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Daily News' }));

    expect(mocks.setCurrentHubId).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/hub/1/dashboard'));
  });

  it('lets a super-admin visiting another hub switch to their own', async () => {
    mocks.hubs = [dailyNews];
    mocks.currentHubId = 3;
    renderHub();
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Daily News' })).not.toHaveAttribute('aria-current');
  });

  describe('toggling a hub list instead of a menu', () => {
    it('shows whether the list is open and asks to toggle it', async () => {
      const onToggleHubList = vi.fn();
      renderHub({ avatar: true, hubListOpen: true, onToggleHubList });

      const toggle = await screen.findByRole('button', { name: 'Switch organization' });
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.queryByRole('button', { name: 'World Desk' })).not.toBeInTheDocument();

      fireEvent.click(toggle);
      expect(onToggleHubList).toHaveBeenCalled();
    });

    it('links to the dashboard for a member of one hub', async () => {
      mocks.hubs = [dailyNews];
      renderHub({ avatar: true, onToggleHubList: vi.fn() });

      expect(await screen.findByRole('link')).toHaveAttribute('href', '/hub/1/dashboard');
    });
  });

  describe('HubList', () => {
    it('lists every hub, marking the current one', () => {
      renderWithProviders(<HubList />);

      expect(screen.getByRole('button', { name: 'Daily News' })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('button', { name: 'World Desk' })).not.toHaveAttribute('aria-current');
    });

    it('switches to another hub’s dashboard', async () => {
      renderWithProviders(<HubList />);

      fireEvent.click(screen.getByRole('button', { name: 'World Desk' }));

      expect(mocks.setCurrentHubId).toHaveBeenCalledWith(2);
      await vi.waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/hub/2/dashboard'));
    });
  });
});
