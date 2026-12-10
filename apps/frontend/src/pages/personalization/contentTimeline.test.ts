import { describe, expect, it } from 'vitest';

import { buildTimeline, cutoffsFor, ignoredBins, monthsToDays, preferredStart, windowsFor } from './contentTimeline';

const TODAY = '2026-12-04';

describe('buildTimeline', () => {
  it('has nothing to chart without dated documents', () => {
    expect(buildTimeline([], TODAY)).toBeUndefined();
  });

  it('runs month by month from the oldest to the current one, filling the months without documents', () => {
    const timeline = buildTimeline([
      { month: '2026-09', published: 4, cited: 1 },
      { month: '2026-11', published: 6, cited: 3 },
    ], TODAY)!;

    expect(timeline.bins).toEqual([
      { start: '2026-09-01', documents: 4, citedShare: 0.25 },
      { start: '2026-10-01', documents: 0, citedShare: 0 },
      { start: '2026-11-01', documents: 6, citedShare: 0.75 },
      { start: '2026-12-01', documents: 0, citedShare: 0 },
    ]);
    expect(timeline.hasCitations).toBe(true);
  });

  it('knows when no answer cited a dated document', () => {
    expect(buildTimeline([{ month: '2026-11', published: 6, cited: 0 }], TODAY)!.hasCitations).toBe(false);
  });
});

describe('positions on the timeline', () => {
  // Three years of documents, a month at a time
  const timeline = buildTimeline(
    Array.from({ length: 36 }, (_, index) => ({ month: `${2024 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`, published: 1, cited: 0 })),
    TODAY,
  )!;

  it('counts a year as 365 days and other months as 30, as the API suggests them', () => {
    expect(monthsToDays(3)).toBe(90);
    expect(monthsToDays(12)).toBe(365);
    expect(monthsToDays(24)).toBe(730);
  });

  it('places a cut-off by the months it leaves out, and none leaves nothing out', () => {
    expect(ignoredBins(timeline, null)).toBe(0);
    // Two years back from Dec 4, 2026 leaves out January to November 2024
    expect(ignoredBins(timeline, 730)).toBe(11);
  });

  it('places what counts as recent by the months before it', () => {
    // 90 days back from Dec 4 is Sep 5, past which September to December lie by their middles
    expect(timeline.bins.length - preferredStart(timeline, 90)).toBe(4);
  });

  it('offers only the ages that reach into the hub’s content', () => {
    expect(cutoffsFor(timeline)).toEqual([null, 180, 365, 730]);
    expect(windowsFor(timeline)).toEqual([30, 60, 90, 180, 365]);
  });
});
