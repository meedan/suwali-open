import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import type { UseQueryResult } from '@tanstack/react-query';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';

import Dashboard from './Dashboard';

vi.mock('@tanstack/react-query', async () => ({
  ...(await vi.importActual('@tanstack/react-query')),
  useQuery: vi.fn(),
}));
vi.mock('@hooks/usePageTitle', () => ({ default: vi.fn() }));
vi.mock('./NeedsAttention', () => ({ default: () => null }));
vi.mock('./PlatformAnalytics', () => ({ default: () => null }));
vi.mock('./PlatformTotals', () => ({ default: () => null }));

describe('Dashboard', () => {
  it('links to each section of the page', () => {
    vi.mocked(useQuery).mockReturnValue({ data: { global_counts: { hubs: 53 } }, isPending: false, error: null, status: 'success' } as UseQueryResult<unknown, unknown>);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <IntlProvider locale="en" messages={{}}>
          <Dashboard />
        </IntlProvider>
      </QueryClientProvider>
    );

    const links = within(screen.getByRole('navigation', { name: 'Page sections' })).getAllByRole('link');
    expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Hubs needing attention', '#hubs-attention'],
      ['Users needing attention', '#users-attention'],
      ['Totals for reports', '#totals'],
      ['Active hubs today (53)', '#analytics'],
      ['Weekly activity', '#trends'],
    ]);
  });
});
