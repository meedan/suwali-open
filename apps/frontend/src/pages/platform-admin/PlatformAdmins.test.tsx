import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { fetchSuperAdmins } from '@services/AdminService';

import { ToastProvider } from '@hooks/useToast';

import PlatformAdmins from './PlatformAdmins';

vi.mock('@services/AdminService');
vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <IntlProvider locale="en" messages={{}}>
          <ToastProvider>
            <PlatformAdmins />
          </ToastProvider>
        </IntlProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('PlatformAdmins', () => {
  it('lists the platform admins under its own heading', async () => {
    vi.mocked(fetchSuperAdmins).mockResolvedValue([
      { id: 3, email: 'ana@meedan.com', admin_write_access: true, created_at: '2026-01-01T00:00:00Z' },
    ]);

    renderPage();

    expect(screen.getByRole('heading', { name: 'Platform admins', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /ana@meedan\.com/ })).toBeInTheDocument();
  });

  it('shows neither the table nor an empty message while the list is loading', () => {
    vi.mocked(fetchSuperAdmins).mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.queryByRole('columnheader', { name: /^Email/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/No platform admins/)).not.toBeInTheDocument();
  });

  it('says the list failed to load instead of showing it as empty', async () => {
    vi.mocked(fetchSuperAdmins).mockRejectedValue(new Error('boom'));

    renderPage();

    expect(await screen.findByText('We couldn’t load the platform admins.')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /^Email/ })).not.toBeInTheDocument();
  });

  it('lists admins by email, and sorts write admins first from the access header', async () => {
    vi.mocked(fetchSuperAdmins).mockResolvedValue([
      { id: 1, email: 'bea@meedan.com', admin_write_access: true, created_at: '2026-01-01T00:00:00Z' },
      { id: 2, email: 'ana@meedan.com', admin_write_access: false, created_at: '2026-01-01T00:00:00Z' },
    ]);
    const emails = () => screen.getAllByRole('link').map(link => link.textContent);

    renderPage();

    await screen.findByRole('link', { name: 'ana@meedan.com' });
    expect(emails()).toEqual(['ana@meedan.com', 'bea@meedan.com']);

    fireEvent.click(within(screen.getByRole('columnheader', { name: /^Access/ })).getByRole('button', { name: 'Sort by this column' }));
    expect(emails()).toEqual(['bea@meedan.com', 'ana@meedan.com']);
  });
});
