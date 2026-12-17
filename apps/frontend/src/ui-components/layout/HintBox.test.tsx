import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import HintBox from './HintBox';

const renderHintBox = (onDismiss?: () => void) => render(
  <IntlProvider locale="en" messages={{}}>
    <HintBox type="warning" body="Heads up" onDismiss={onDismiss} />
  </IntlProvider>
);

describe('HintBox', () => {
  it('calls onDismiss from its close button', () => {
    const onDismiss = vi.fn();
    renderHintBox(onDismiss);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('has no close button without onDismiss', () => {
    renderHintBox();

    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });
});
