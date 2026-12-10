import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { TuningStatus } from './tuning';
import { TuningStatusLabel } from './TuningText';

const renderStatus = (status: TuningStatus) => render(
  <IntlProvider locale="en" messages={{}}>
    <TuningStatusLabel recommendedValue="Short" status={status} />
  </IntlProvider>
);

describe('TuningStatusLabel', () => {
  it('names the recommended option until the admin chooses one', () => {
    renderStatus('recommended');

    expect(screen.getByText('Recommended: Short')).toBeInTheDocument();
  });

  it('matches when the option is the recommended one', () => {
    renderStatus('matches');

    expect(screen.getByText('Matches your data')).toBeInTheDocument();
  });

  it('says the admin chose another option', () => {
    renderStatus('overridden');

    expect(screen.getByText('Set by you')).toBeInTheDocument();
  });

  it('waits for data while nothing confirms the setting', () => {
    renderStatus('waiting');

    expect(screen.getByText('Not enough data yet')).toBeInTheDocument();
  });

  it('says nothing without a recommendation', () => {
    const { container } = renderStatus('insufficient');

    expect(container).toBeEmptyDOMElement();
  });
});
