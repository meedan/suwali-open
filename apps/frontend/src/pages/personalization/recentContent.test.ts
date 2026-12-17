import { describe, expect, it } from 'vitest';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import { durationUnit, recentContentState } from './recentContent';

const preferRecent = (window: number | null = 90) => buildTuningSuggestions({
  recency_first: { value: true, reasons: [] },
  recency_window_days: { value: window, reasons: [] },
});

const cutoffAt = (days: number) => buildTuningSuggestions({ max_content_age_days: { value: days, reasons: [] } });

describe('recentContentState', () => {
  it('treats an unset setting as weighing all content equally, using all of it, over the default window', () => {
    expect(recentContentState(buildHub())).toMatchObject({
      current: 'equal',
      recommended: undefined,
      windowDays: 30,
      cutoff: null,
      status: 'insufficient',
    });
  });

  it('recommends a change until the admin saves a choice', () => {
    expect(recentContentState(buildHub({ tuning: {} }), preferRecent()).weightingStatus).toBe('recommended');
    expect(recentContentState(buildHub({ tuning: { recency_first: false } }), preferRecent()).weightingStatus).toBe('overridden');
  });

  it('matches only once what counts as recent is the suggested window too', () => {
    expect(recentContentState(buildHub({ tuning: { recency_first: true, recency_window_days: 90 } }), preferRecent()).weightingStatus).toBe('matches');
    expect(recentContentState(buildHub({ tuning: { recency_first: true } }), preferRecent()).weightingStatus).toBe('overridden');
    // Without a suggested window, any window matches
    expect(recentContentState(buildHub({ tuning: { recency_first: true } }), preferRecent(null)).weightingStatus).toBe('matches');
  });

  it('recommends nothing from the fallback on document count, whatever is saved', () => {
    const overThreshold = buildTuningSuggestions({
      recency_first: {
        value: true,
        reasons: [
          { code: 'not_enough_citations', data: { citations_count: 3, dated_citations_count: 3, answers_count: 5, minimum: 20 } },
          { code: 'documents_over_threshold', data: { documents_count: 240, threshold: 100 } },
        ],
      },
    });

    for (const tuning of [{}, { recency_first: true }, { recency_first: false }]) {
      expect(recentContentState(buildHub({ tuning }), overThreshold)).toMatchObject({ recommended: undefined, status: 'waiting' });
    }
    expect(recentContentState(buildHub(), overThreshold).weightingReasons.map(({ code }) => code)).toEqual(['not_enough_citations']);
  });

  it('recommends a cut-off on its own, and counts a saved one, even none, as the admin’s choice', () => {
    expect(recentContentState(buildHub({ tuning: {} }), cutoffAt(730))).toMatchObject({ recommendedCutoff: 730, cutoffStatus: 'recommended' });
    expect(recentContentState(buildHub({ tuning: { max_content_age_days: null } }), cutoffAt(730)).cutoffStatus).toBe('overridden');
    expect(recentContentState(buildHub({ tuning: { max_content_age_days: 730 } }), cutoffAt(730)).cutoffStatus).toBe('matches');
    expect(recentContentState(buildHub({ tuning: {} }), buildTuningSuggestions()).cutoffStatus).toBe('insufficient');
  });

  it('stands where its most pressing part does', () => {
    expect(recentContentState(buildHub({ tuning: {} }), cutoffAt(730)).status).toBe('recommended');
    expect(recentContentState(buildHub({ tuning: { max_content_age_days: null } }), cutoffAt(730)).status).toBe('overridden');
  });

  it('adds the window’s own reasons to the weighting ones, without repeating any', () => {
    const citations = { code: 'cited_documents_within_window' as const, data: { citations_count: 40, dated_citations_count: 40, answers_count: 20, window_days: 90, percent: 85 } };
    const undated = { code: 'documents_without_date' as const, data: { count: 5, percent: 10 } };
    const suggestions = buildTuningSuggestions({
      recency_first: { value: true, reasons: [citations] },
      recency_window_days: { value: 90, reasons: [citations, undated] },
    });

    expect(recentContentState(buildHub(), suggestions).weightingReasons.map(({ code }) => code))
      .toEqual(['cited_documents_within_window', 'documents_without_date']);
  });
});

describe('durationUnit', () => {
  it('names a duration in the largest whole unit it fills', () => {
    expect(durationUnit(7)).toEqual({ unit: 'week', count: 1 });
    expect(durationUnit(30)).toEqual({ unit: 'day', count: 30 });
    expect(durationUnit(90)).toEqual({ unit: 'month', count: 3 });
    expect(durationUnit(730)).toEqual({ unit: 'year', count: 2 });
    expect(durationUnit(10)).toEqual({ unit: 'day', count: 10 });
  });
});
