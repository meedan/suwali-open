import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { TuningSuggestions } from '@customTypes/hub';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import { recentContentState } from './recentContent';
import { RecentContentStatus } from './RecentContentText';

const preferRecent = { value: true, reasons: [] };
const cutoff = { value: 730, reasons: [] };

const renderStatus = (suggestions: TuningSuggestions) => render(
  <IntlProvider locale="en" messages={{}}>
    <RecentContentStatus state={recentContentState(buildHub({ tuning: {} }), suggestions)} />
  </IntlProvider>
);

describe('RecentContentStatus', () => {
  it('names the recommended option', () => {
    renderStatus(buildTuningSuggestions({ recency_first: preferRecent }));

    expect(screen.getByText('Recommended: Prefer recent content')).toBeInTheDocument();
  });

  it('names the recommended cut-off when only that would change', () => {
    renderStatus(buildTuningSuggestions({ max_content_age_days: cutoff }));

    expect(screen.getByText('Recommended: Ignore content older than 2 years')).toBeInTheDocument();
  });

  it('waits for data while the setting only matches the fallback on document count', () => {
    renderStatus(buildTuningSuggestions());

    expect(screen.getByText('Not enough data yet')).toBeInTheDocument();
  });

  it('counts the changes when both parts would change', () => {
    renderStatus(buildTuningSuggestions({ recency_first: preferRecent, max_content_age_days: cutoff }));

    expect(screen.getByText('Recommended: 2 changes')).toBeInTheDocument();
  });
});
