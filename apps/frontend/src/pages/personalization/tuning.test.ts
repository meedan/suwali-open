import { describe, expect, it } from 'vitest';

import { overallStatus, tuningStatus } from './tuning';

describe('tuningStatus', () => {
  it('is insufficient without a recommendation, whatever is saved', () => {
    expect(tuningStatus({ hasRecommendation: false, matches: false, saved: true })).toBe('insufficient');
  });

  it('matches the recommendation, saved or not', () => {
    expect(tuningStatus({ hasRecommendation: true, matches: true, saved: false })).toBe('matches');
    expect(tuningStatus({ hasRecommendation: true, matches: true, saved: true })).toBe('matches');
  });

  it('recommends a change until the admin saves a choice', () => {
    expect(tuningStatus({ hasRecommendation: true, matches: false, saved: false })).toBe('recommended');
    expect(tuningStatus({ hasRecommendation: true, matches: false, saved: true })).toBe('overridden');
  });
});

describe('overallStatus', () => {
  it('stands where its most pressing part does', () => {
    expect(overallStatus(['matches', 'recommended'])).toBe('recommended');
    expect(overallStatus(['matches', 'overridden'])).toBe('overridden');
    expect(overallStatus(['insufficient', 'waiting'])).toBe('waiting');
    expect(overallStatus(['insufficient', 'insufficient'])).toBe('insufficient');
  });
});
