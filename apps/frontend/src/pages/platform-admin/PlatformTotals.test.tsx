import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { fetchPlatformTotals, type PlatformTotals as Totals } from '@services/AdminService';

import PlatformTotals from './PlatformTotals';

vi.mock('@services/AdminService');

const totals: Totals = {
  hubs: { created: 69, active: 53, deleted: 16 },
  organizations: { created: 60, active: 50 },
  end_users: { total: 28, by_platform: { telegram: 14, whatsapp: 14 } },
  end_users_reached: null,
  questions: { total: 116, answered: 93, unanswered: 23 },
  end_user_messages: 181,
  end_users_counted_since: '2026-02-03T00:00:00Z',
};

const renderTotals = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <IntlProvider locale="en" messages={{}}>
        <TooltipPrimitive.Provider>
          <PlatformTotals />
        </TooltipPrimitive.Provider>
      </IntlProvider>
    </QueryClientProvider>
  );

describe('PlatformTotals', () => {
  beforeEach(() => {
    vi.mocked(fetchPlatformTotals).mockReset().mockResolvedValue(totals);
  });

  it('shows all-time hubs, organizations, and end-users with their splits', async () => {
    renderTotals();

    await waitFor(() => expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['53 active', '16 deleted', '50 with an active hub', '14 on WhatsApp', '14 on Telegram', '0 on SMS', '0 on Signal', '93 answered', '23 not answered']));
    expect(screen.getByText('Hubs created').nextElementSibling).toHaveTextContent('69');
    expect(screen.getByText('End-users reached').nextElementSibling).toHaveTextContent('28');
    expect(screen.getByText('Questions asked').nextElementSibling).toHaveTextContent('116');
    expect(screen.getByText('Messages from end-users').nextElementSibling).toHaveTextContent('181');
    expect(screen.getByText('Questions and messages from end-users count hubs that still exist.')).toBeInTheDocument();
    expect(screen.getByText(/deleted before Feb 3, 2026 can’t be counted/)).toBeInTheDocument();
    expect(fetchPlatformTotals).toHaveBeenCalledWith({ from: undefined });
  });

  it('asks for the chosen period, starting at the beginning of the year in UTC', async () => {
    renderTotals();
    await screen.findByText('End-users reached');

    fireEvent.click(screen.getByRole('radio', { name: 'This year' }));

    const year = new Date().getUTCFullYear();
    await waitFor(() => expect(fetchPlatformTotals).toHaveBeenLastCalledWith({ from: `${year}-01-01T00:00:00.000Z` }));
  });

  it('shows the end-users reached in a period next to the new ones', async () => {
    vi.mocked(fetchPlatformTotals).mockResolvedValue({ ...totals, end_users: { total: 5, by_platform: { telegram: 5 } }, end_users_reached: { total: 12, by_platform: { whatsapp: 12 } } });
    renderTotals();
    await screen.findByText('End-users reached');

    fireEvent.click(screen.getByRole('radio', { name: 'Last 12 months' }));

    await waitFor(() => expect(screen.getByText('End-users reached').nextElementSibling).toHaveTextContent('12'));
    expect(screen.getByText('New end-users').nextElementSibling).toHaveTextContent('5');
    expect(screen.getByText('End-users reached in a period counts hubs that still exist.')).toBeInTheDocument();
  });
});
