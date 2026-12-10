import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Hub, TuningSuggestions } from '@customTypes/hub';

import { updateHubTuning } from '@services/HubService';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import RecentContentForm from './RecentContentForm';

vi.mock('@services/HubService', () => ({
  updateHubTuning: vi.fn(),
}));

// The chart needs a real layout to draw; its slider, passed in as its control, is what the admin sets
vi.mock('./ContentAgeChart', () => ({
  default: ({ control }: { control: React.ReactNode }) => <div>{control}</div>,
}));

const overThreshold = { code: 'documents_over_threshold' as const, data: { documents_count: 240, threshold: 100 } };

const preferRecent = (overrides: Partial<TuningSuggestions> = {}) => buildTuningSuggestions({
  recency_first: { value: true, reasons: [overThreshold] },
  ...overrides,
});

// Three years of dated documents up to this month
const threeYears = Array.from({ length: 36 }, (_, index) => {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - 35 + index);
  return { month: date.toISOString().slice(0, 7), published: 3, cited: 1 };
});

const renderForm = (hub: Partial<Hub>, suggestions?: TuningSuggestions) => {
  const onSuccess = vi.fn();
  render(
    <IntlProvider locale="en" messages={{}}>
      <TooltipPrimitive.Provider>
        <RecentContentForm hub={buildHub(hub)} suggestions={suggestions} onError={vi.fn()} onSuccess={onSuccess} />
      </TooltipPrimitive.Provider>
    </IntlProvider>
  );
  return { onSuccess };
};

describe('RecentContentForm', () => {
  beforeEach(() => {
    vi.mocked(updateHubTuning).mockReset().mockResolvedValue(buildHub());
  });

  describe('without dated documents', () => {
    it('says the settings change nothing yet, instead of offering controls', () => {
      renderForm({ tuning: {} });

      expect(screen.getByText(/None of your documents has a publication date yet/)).toBeInTheDocument();
      expect(screen.queryByRole('slider')).not.toBeInTheDocument();
      expect(screen.queryByText('Recommended for your chatbot')).not.toBeInTheDocument();
    });

    it('starts on an open recommendation, with the reason for it', () => {
      renderForm({ tuning: {} }, preferRecent());

      expect(screen.getByText('Recommended for your chatbot')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save recent content' })).toBeEnabled();
      expect(screen.getByText('240')).toBeInTheDocument();
      expect(screen.getByText(/With more than 100, recent documents can get lost/)).toBeInTheDocument();
    });

    it('saves only the part that changed', async () => {
      const { onSuccess } = renderForm({ tuning: {} }, preferRecent());

      fireEvent.click(screen.getByRole('button', { name: 'Save recent content' }));

      await waitFor(() => expect(onSuccess).toHaveBeenCalled());
      expect(updateHubTuning).toHaveBeenCalledWith(1, { recency_first: true });
    });

    it('keeps the current settings by saving them as the admin’s choice', async () => {
      renderForm({ tuning: {} }, preferRecent({ max_content_age_days: { value: 730, reasons: [] } }));

      fireEvent.click(screen.getByRole('button', { name: 'Keep current setting' }));

      await waitFor(() => expect(updateHubTuning).toHaveBeenCalledWith(1, { recency_first: false, max_content_age_days: null }));
    });

    it('starts on the saved option once the admin chose against the recommendation', () => {
      renderForm({ tuning: { recency_first: false } }, preferRecent());

      expect(screen.getByRole('button', { name: 'Save recent content' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Keep current setting' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Use recommended option' }));
      expect(screen.getByRole('button', { name: 'Save recent content' })).toBeEnabled();
    });

    it('waits for data while the setting only matches the fallback on document count', () => {
      renderForm({ tuning: {} }, buildTuningSuggestions());

      expect(screen.getByText('Not enough data yet')).toBeInTheDocument();
      expect(screen.queryByText('Your settings match your data')).not.toBeInTheDocument();
      expect(screen.queryByText('Recommended')).not.toBeInTheDocument();
      // the reason, not the explanation under "Based on…", which repeats the threshold
      expect(screen.getByText(/once you have more than 100\.$/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Use recommended option' })).not.toBeInTheDocument();
    });

    it('says the settings match once answers confirm them', () => {
      const cited = { code: 'content_newer_than_windows' as const, data: { oldest_published_on: '2026-11-02', shortest_window_days: 30 } };
      renderForm({ tuning: {} }, buildTuningSuggestions({ recency_first: { value: false, reasons: [cited] } }));

      expect(screen.getByText('Your settings match your data')).toBeInTheDocument();
    });
  });

  describe('with dated documents', () => {
    const suggestions = preferRecent({
      answers_count: 120,
      recency_window_days: { value: 90, reasons: [] },
      max_content_age_days: { value: 730, reasons: [] },
      documents_by_month: threeYears,
    });

    it('sets both parts on the timeline, starting on what is recommended', () => {
      renderForm({ tuning: {} }, suggestions);

      expect(screen.queryByRole('radio', { name: /Prefer recent content/ })).not.toBeInTheDocument();
      expect(screen.getByRole('slider', { name: 'Oldest content to use' })).toHaveAttribute('aria-valuetext', 'Ignore content older than 2 years (recommended)');
      expect(screen.getByRole('slider', { name: 'What counts as recent' })).toHaveAttribute('aria-valuetext', 'The last 3 months (recommended)');
      expect(screen.getByText('Based on 120 answers over the last 30 days')).toBeInTheDocument();
      // the rules read their numbers from the API, not from copies in the frontend
      expect(screen.getByText(/the shortest period within which at least 80% of the documents cited were published/)).toBeInTheDocument();
    });

    it('names each recommendation and where it shows on the timeline', () => {
      renderForm({ tuning: {} }, suggestions);

      expect(screen.getByRole('heading', { name: /Prefer content from the last 3 months/ })).toBeInTheDocument();
      expect(screen.getByText(/they’re in the “Preferred” box/)).toBeInTheDocument();
      expect(screen.getByText(/they fall outside the “Available to your chatbot” box/)).toBeInTheDocument();
    });

    it('saves every part it changes', async () => {
      renderForm({ tuning: {} }, suggestions);

      fireEvent.click(screen.getByRole('button', { name: 'Save recent content' }));

      await waitFor(() => expect(updateHubTuning).toHaveBeenCalledWith(1, { recency_first: true, recency_window_days: 90, max_content_age_days: 730 }));
    });

    it('moves both handles back to the current settings', () => {
      renderForm({ tuning: {} }, suggestions);

      fireEvent.click(screen.getByRole('radio', { name: 'Current' }));

      expect(screen.getByRole('slider', { name: 'Oldest content to use' })).toHaveAttribute('aria-valuetext', 'Use all content, however old');
      expect(screen.getByRole('slider', { name: 'What counts as recent' })).toHaveAttribute('aria-valuetext', 'All content equally');
      expect(screen.getByRole('button', { name: 'Save recent content' })).toBeDisabled();
    });

    it('moves a handle a month at a time with the arrow keys', () => {
      renderForm({ tuning: { recency_first: true, recency_window_days: 90, max_content_age_days: 730 } }, suggestions);

      fireEvent.keyDown(screen.getByRole('slider', { name: 'What counts as recent' }), { key: 'ArrowLeft' });

      expect(screen.getByRole('slider', { name: 'What counts as recent' })).toHaveAttribute('aria-valuetext', 'The last 4 months');
    });
  });
});
