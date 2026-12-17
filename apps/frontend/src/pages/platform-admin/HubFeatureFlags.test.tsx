import { Toast as ToastPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import { updateAdminHub } from '@services/AdminService';

import { ToastProvider } from '@hooks/useToast';

import HubFeatureFlags from './HubFeatureFlags';

vi.mock('@services/AdminService', () => ({
  updateAdminHub: vi.fn().mockResolvedValue({}),
}));

vi.mock('@hooks/useCapabilities', () => ({
  useCan: () => ({ allowed: true }),
}));

describe('HubFeatureFlags', () => {
  it('sends only the flag that was toggled and refreshes the hub the session renders flags from', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['/hubs/7'], { id: 7 });
    render(
      <QueryClientProvider client={queryClient}>
        <IntlProvider locale="en" messages={{}}>
          <ToastPrimitive.Provider>
            <ToastProvider>
              <HubFeatureFlags
                hubId={7}
                flags={[
                  { name: 'SIGNAL', description: 'Lets the hub connect a Signal number', enabled: true },
                  { name: 'RECENT_CONTENT_TUNING', description: 'Shows the Recent content section', enabled: false },
                ]}
              />
            </ToastProvider>
            <ToastPrimitive.Viewport />
          </ToastPrimitive.Provider>
        </IntlProvider>
      </QueryClientProvider>
    );

    expect(screen.getByRole('checkbox', { name: /^SIGNAL/ })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: /^RECENT_CONTENT_TUNING/ }));

    expect(await screen.findByText('Feature flag updated.')).toBeInTheDocument();
    expect(updateAdminHub).toHaveBeenCalledWith(7, { allowed_features: { RECENT_CONTENT_TUNING: true } });
    expect(queryClient.getQueryState(['/hubs/7'])?.isInvalidated).toBe(true);
  });
});
