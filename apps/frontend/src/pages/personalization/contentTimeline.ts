import type { TuningSuggestions } from '@customTypes/hub';

// One month of the hub's dated documents: how many were published, and their share of what recent answers cite
export type MonthBin = { start: string; documents: number; citedShare: number };

// The hub's dated documents month by month, from the oldest to the current month, as of today
export type ContentTimeline = { today: string; bins: MonthBin[]; hasCitations: boolean };

// An age the slider sets, in days as the API stores it, or none for a cut-off that keeps everything
export type Cutoff = number | null;

const DAY = 86_400_000;

// Months as 30 days and years as 365, as the API suggests them, so a handle on 12 months is the suggested 365 days
export const monthsToDays = (months: number) => (months % 12 === 0 ? (months / 12) * 365 : months * 30);

// The ages named on the slider: 6 months and 1, 2 and 5 years, then 1, 2, 3, 6 and 12 months
const CUTOFF_OPTIONS = [180, 365, 730, 1825];
const WINDOW_OPTIONS = [30, 60, 90, 180, 365];

const time = (date: string) => new Date(date).getTime();

const addMonths = (date: string, months: number) => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next.toISOString().slice(0, 10);
};

export const binEnd = (start: string) => addMonths(start, 1);

// A month counts as on one side of a date by its middle, so one that straddles it goes where most of it lies
const middle = (start: string) => (time(start) + time(binEnd(start))) / 2;

const ageStart = (timeline: ContentTimeline, days: number) => time(timeline.today) - days * DAY;

export const isIgnored = (timeline: ContentTimeline, start: string, cutoff: Cutoff) =>
  cutoff !== null && middle(start) < ageStart(timeline, cutoff);

export const isPreferred = (timeline: ContentTimeline, start: string, window: number) => middle(start) >= ageStart(timeline, window);

// Where a cut-off falls, as how many of the oldest months it leaves out
export const ignoredBins = (timeline: ContentTimeline, cutoff: Cutoff) =>
  timeline.bins.filter(({ start }) => isIgnored(timeline, start, cutoff)).length;

// Where the preferred range starts for a window, as how many months lie before it
export const preferredStart = (timeline: ContentTimeline, window: number) =>
  timeline.bins.length - timeline.bins.filter(({ start }) => isPreferred(timeline, start, window)).length;

const reachesPastOldest = (timeline: ContentTimeline, days: number) => ageStart(timeline, days) > time(timeline.bins[0].start);

// Only the cut-offs that would leave anything out of this hub's content
export const cutoffsFor = (timeline: ContentTimeline): Cutoff[] =>
  [null, ...CUTOFF_OPTIONS.filter(days => reachesPastOldest(timeline, days))];

// Only the windows shorter than the hub's content, as a longer one prefers everything
export const windowsFor = (timeline: ContentTimeline) => WINDOW_OPTIONS.filter(days => reachesPastOldest(timeline, days));

// Months with no documents are filled in, so the timeline is even; nothing to chart without dated documents
export const buildTimeline = (
  byMonth: TuningSuggestions['documents_by_month'],
  today = new Date().toISOString().slice(0, 10),
): ContentTimeline | undefined => {
  if (byMonth.length === 0) return undefined;

  const counts = new Map(byMonth.map(({ month, published, cited }) => [month, { published, cited }]));
  const totalCited = byMonth.reduce((sum, { cited }) => sum + cited, 0);
  const currentMonth = `${today.slice(0, 7)}-01`;
  const bins: MonthBin[] = [];

  for (let start = `${byMonth[0].month}-01`; start <= currentMonth; start = addMonths(start, 1)) {
    const { published = 0, cited = 0 } = counts.get(start.slice(0, 7)) ?? {};
    bins.push({ start, documents: published, citedShare: totalCited ? cited / totalCited : 0 });
  }

  return { today, bins, hasCitations: totalCited > 0 };
};
