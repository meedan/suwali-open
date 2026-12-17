import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Hub, TuningSuggestions } from '@customTypes/hub';

import { updateHubTuning } from '@services/HubService';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import RecentContentForm from './RecentContentForm';

// Which months a window covers depends on the day of the month, so the arrow-key test failed on some days
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));

vi.mock('@services/HubService', () => ({
  updateHubTuning: vi.fn(),
}));

// The preview has its own tests; here only the unsaved tuning each form hands it matters
vi.mock('./TuningPreview', () => ({
  default: ({ tuning }: { tuning: object }) => <output aria-label="Preview tuning">{JSON.stringify(tuning)}</output>,
}));

// The chart needs a real layout to draw; its slider, passed in as its control, is what the admin sets
vi.mock('./ContentAgeChart', () => ({
  default: ({ control }: { control: React.ReactNode }) => <div>{control}</div>,
}));

const citedRecently = { code: 'cited_documents_within_window' as const, data: { citations_count: 40, dated_citations_count: 40, answers_count: 20, window_days: 90, percent: 85 } };

const preferRecent = (overrides: Partial<TuningSuggestions> = {}) => buildTuningSuggestions({
  recency_first: { value: true, reasons: [citedRecently] },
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
      expect(screen.getByText('85%')).toBeInTheDocument();
      expect(screen.getByText(/of the documents cited in recent answers were published less than/)).toBeInTheDocument();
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

    it('recommends nothing while answers cite too few documents', () => {
      renderForm({ tuning: {} }, buildTuningSuggestions());

      expect(screen.getByText('Not enough data yet')).toBeInTheDocument();
      expect(screen.queryByText('Your settings match your data')).not.toBeInTheDocument();
      expect(screen.queryByText('Recommended')).not.toBeInTheDocument();
      expect(screen.getByText(/We recommend settings once there are 20\.$/)).toBeInTheDocument();
      expect(screen.queryByText(/documents in your hub/)).not.toBeInTheDocument();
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

    it('previews answers with every part as set, before it is saved', () => {
      renderForm({ tuning: {} }, suggestions);

      expect(screen.getByRole('status', { name: 'Preview tuning' }))
        .toHaveTextContent('{"recency_first":true,"recency_window_days":90,"max_content_age_days":730}');
      expect(updateHubTuning).not.toHaveBeenCalled();
    });

    it('previews with what counts as recent kept within the cut-off, as the API requires', () => {
      renderForm({ tuning: { recency_window_days: 365 } }, buildTuningSuggestions({
        max_content_age_days: { value: 180, reasons: [] },
        documents_by_month: threeYears,
      }));

      expect(screen.getByRole('status', { name: 'Preview tuning' }))
        .toHaveTextContent('{"recency_first":false,"max_content_age_days":180,"recency_window_days":180}');
    });

    it('moves both handles back to the current settings', () => {
      renderForm({ tuning: {} }, suggestions);

      fireEvent.click(screen.getByRole('radio', { name: 'Current' }));

      expect(screen.getByRole('slider', { name: 'Oldest content to use' })).toHaveAttribute('aria-valuetext', 'Use all content, however old');
      expect(screen.getByRole('slider', { name: 'What counts as recent' })).toHaveAttribute('aria-valuetext', 'All content equally');
      expect(screen.getByRole('button', { name: 'Save recent content' })).toBeDisabled();
    });

    it('offers no recommended preset while answers cite too few documents', () => {
      const fallback = buildTuningSuggestions({
        recency_first: { value: true, reasons: buildTuningSuggestions().recency_first.reasons },
        documents_by_month: threeYears,
      });
      renderForm({ tuning: { recency_first: false } }, fallback);

      expect(screen.getByText('Not enough data yet')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Recommended' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Use recommended option' })).not.toBeInTheDocument();
    });

    it('moves a handle a month at a time with the arrow keys', () => {
      renderForm({ tuning: { recency_first: true, recency_window_days: 90, max_content_age_days: 730 } }, suggestions);

      fireEvent.keyDown(screen.getByRole('slider', { name: 'What counts as recent' }), { key: 'ArrowLeft' });

      expect(screen.getByRole('slider', { name: 'What counts as recent' })).toHaveAttribute('aria-valuetext', 'The last 4 months');
    });
  });
});
