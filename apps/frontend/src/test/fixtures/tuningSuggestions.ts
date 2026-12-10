import type { TuningSuggestions } from '@customTypes/hub';

// A hub whose answers haven't cited enough documents yet, so the API falls back on its document count and suggests
// weighing all content equally; pass only the fields a test cares about
export const buildTuningSuggestions = (overrides: Partial<TuningSuggestions> = {}): TuningSuggestions => ({
  checked_at: '2026-12-09T15:00:00Z',
  period_days: 30,
  answers_count: 0,
  thresholds: {
    minimum_citations: 20,
    recency_first_documents: 100,
    window_coverage_percent: 80,
    max_age_coverage_percent: 95,
    max_age_minimum_ignored_percent: 5,
  },
  recency_first: {
    value: false,
    reasons: [
      { code: 'not_enough_citations', data: { citations_count: 0, dated_citations_count: 0, answers_count: 0, minimum: 20 } },
      { code: 'documents_under_threshold', data: { documents_count: 12, threshold: 100 } },
    ],
  },
  recency_window_days: { value: null, reasons: [] },
  max_content_age_days: { value: null, reasons: [] },
  answer_length: { value: null, reasons: [{ code: 'sms_not_connected' }] },
  documents_by_month: [],
  undated_documents_count: 0,
  ...overrides,
});
