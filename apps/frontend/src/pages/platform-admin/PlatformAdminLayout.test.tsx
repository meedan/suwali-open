import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import PlatformAdminLayout from './PlatformAdminLayout';

const capabilities = vi.hoisted(() => ({ writeAdmin: true }));

vi.mock('@hooks/useCapabilities', () => ({
  useCan: (action: string) => ({ allowed: action === 'IS_WRITE_ADMIN' ? capabilities.writeAdmin : true }),
}));
vi.mock('@hooks/useHubPath', () => ({ useHubPath: () => (path: string) => `/hub/1${path}` }));

const renderAt = (path: string) =>
  render(
    <IntlProvider locale="en" messages={{}}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<PlatformAdminLayout />}>
            <Route path="*" element={<main>Page content</main>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </IntlProvider>
  );

const nav = () => screen.getByRole('navigation', { name: 'Platform admin' });

describe('PlatformAdminLayout', () => {
  it('shows the section links above the page', () => {
    capabilities.writeAdmin = true;
    renderAt('/platform-admin');

    expect(within(nav()).getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Platform admin', '/platform-admin'],
      ['Hubs', '/platform-admin/hubs'],
      ['Users', '/platform-admin/users'],
      ['Reports', '/platform-admin/message-reports'],
      ['Export', '/platform-admin/export-hub-conversations'],
    ]);
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });

  it('shows the pages of the current section in their own row', () => {
    capabilities.writeAdmin = true;
    renderAt('/platform-admin/attention');

    const pages = screen.getByRole('navigation', { name: 'Users' });
    expect(within(pages).getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['All users', '/platform-admin/users'],
      ['Users needing attention', '/platform-admin/attention'],
      ['Platform admins', '/platform-admin/platform-admins'],
    ]);
    expect(within(pages).getByRole('link', { current: 'page' })).toHaveAccessibleName('Users needing attention');
    expect(within(nav()).getByRole('link', { current: true })).toHaveAccessibleName('Users');
  });

  it('leaves out the platform admins link for read-only admins', () => {
    capabilities.writeAdmin = false;
    renderAt('/platform-admin/users');

    expect(within(screen.getByRole('navigation', { name: 'Users' })).queryByRole('link', { name: 'Platform admins' })).not.toBeInTheDocument();
  });

  it.each([
    ['/platform-admin', 'Platform admin', null],
    ['/platform-admin/hubs', 'Hubs', 'Active hubs'],
    ['/platform-admin/hubs/4', 'Hubs', 'Active hubs'],
    ['/platform-admin/churned-hubs', 'Hubs', 'Churned hubs'],
    ['/platform-admin/hubs/4/deleted', 'Hubs', 'Churned hubs'],
    ['/platform-admin/users', 'Users', 'All users'],
    ['/platform-admin/users/7', 'Users', 'All users'],
    ['/platform-admin/attention', 'Users', 'Users needing attention'],
    ['/platform-admin/platform-admins', 'Users', 'Platform admins'],
    ['/platform-admin/message-reports', 'Reports', null],
    ['/platform-admin/export-hub-conversations', 'Export', null],
  ])('marks the section and page %s belongs to as current', (path, section, page) => {
    capabilities.writeAdmin = true;
    renderAt(path);

    expect(within(nav()).getByRole('link', { current: page ? true : 'page' })).toHaveAccessibleName(section);
    if (page) {
      expect(within(screen.getByRole('navigation', { name: section })).getByRole('link', { current: 'page' })).toHaveAccessibleName(page);
    } else {
      expect(screen.getAllByRole('navigation')).toHaveLength(1);
    }
  });

  it('links back out to the main app', () => {
    renderAt('/platform-admin');

    expect(screen.getByRole('link', { name: 'Back to Suwali' })).toHaveAttribute('href', '/hub/1/dashboard');
  });
});
