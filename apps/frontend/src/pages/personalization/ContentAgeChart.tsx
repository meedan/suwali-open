import clsx from 'clsx';
import { useId } from 'react';
import { FormattedMessage, FormattedNumber, type IntlShape, useIntl } from 'react-intl';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceArea, Tooltip, XAxis, YAxis } from 'recharts';

import { CHART_VISUAL_CONSTANTS, TOOLTIP_STYLES } from '@helpers/chart';

import Legend from '@ui-components/layout/Legend';

import styles from './ContentAgeChart.module.css';
import { AXIS_WIDTH, PLOT_AREA } from './contentAgeLayout';
import { type ContentTimeline, type Cutoff, isIgnored, isPreferred, type MonthBin } from './contentTimeline';
import { durationText } from './recentContent';

// A hue apart from the bars and the preferred shading, so where answers reach never reads as part of the options
const BAND_COLOR = 'var(--color-green-33)';

type Anchor = 'start' | 'center' | 'end';

const anchorClass: Record<Anchor, string> = { start: styles.start, center: styles.center, end: styles.end };

// How close, as a share of the timeline, a date label can come to a handle's age before it gives way
const MARK_CLEARANCE = 0.05;

const monthLabel = (intl: IntlShape, start: string) => intl.formatDate(start, { month: 'long', year: 'numeric', timeZone: 'UTC' });

// Years label a long timeline; a short one, with fewer than two new years in it, is labelled every quarter
const axisTicks = (rows: MonthBin[]) => {
  const years = rows.filter((row, index) => index > 0 && row.start.slice(0, 4) !== rows[index - 1].start.slice(0, 4)).map(({ start }) => start);
  if (years.length >= 2) return { ticks: years, format: { year: 'numeric' } as const };
  return { ticks: rows.filter(({ start }) => (Number(start.slice(5, 7)) - 1) % 3 === 0).map(({ start }) => start), format: { month: 'short', year: '2-digit' } as const };
};

const MonthTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: MonthBin }[] }) => {
  const intl = useIntl();
  if (!active || !payload?.length) return null;
  const { start, documents, citedShare } = payload[0].payload;

  return (
    <div style={TOOLTIP_STYLES.CONTENT}>
      <strong>{monthLabel(intl, start)}</strong>
      <FormattedMessage
        id="recentContent.documentsCount"
        defaultMessage="{count, plural, one {# document} other {# documents}}"
        description="In a chart of content over time, how many documents were published in a period. Example: 42 documents"
        tagName="p"
        values={{ count: documents }}
      />
      <FormattedMessage
        id="recentContent.citedShare"
        defaultMessage="{share} of what answers cite"
        description="In a chart of content over time, the share of documents cited by recent answers that were published in a period. Example: 12% of what answers cite"
        tagName="p"
        values={{ share: <FormattedNumber key="share" maximumFractionDigits={1} style="percent" value={citedShare} /> }}
      />
    </div>
  );
};

// Averages each month with its neighbours, over about a tenth of the span, so the band shows the shape of where
// answers reach rather than each month's jitter
const smooth = (shares: number[]) => {
  const radius = Math.max(1, Math.round(shares.length / 20));
  return shares.map((_, index) => {
    const near = shares.slice(Math.max(0, index - radius), index + radius + 1);
    return near.reduce((sum, share) => sum + share, 0) / near.length;
  });
};

// A band under the bars, darker where answers cite more; a square-root scale keeps a smaller peak visible next to
// a larger one. Its stops sit at the middle of each bar, so it lines up with the chart above.
const CitedBand = ({ shares }: { shares: number[] }) => {
  const id = useId();
  const smoothed = smooth(shares);
  const max = Math.max(...smoothed);

  return (
    <svg aria-hidden className={styles.band} height={16} preserveAspectRatio="none" style={PLOT_AREA}>
      <defs>
        <linearGradient id={id}>
          {smoothed.map((share, index) => (
            <stop
              key={index}
              offset={(index + 0.5) / smoothed.length}
              stopColor={BAND_COLOR}
              stopOpacity={Math.max(0.06, Math.sqrt(share / max))}
            />
          ))}
        </linearGradient>
      </defs>
      <rect fill={`url(#${id})`} height="100%" width="100%" />
    </svg>
  );
};

type ContentAgeChartProps = {
  timeline: ContentTimeline;
  // Controls lined up with the plot, between the title and the chart they shade
  control?: React.ReactNode;
  // Shades what counts as recent, when the chatbot prefers recent content
  window?: number;
  cutoff: Cutoff;
};

// When the hub's dated documents were published, month by month, and below, how much answers draw on each month.
// The options chosen shade what is preferred and what is ignored.
const ContentAgeChart = ({ timeline, window, cutoff, control }: ContentAgeChartProps) => {
  const intl = useIntl();
  const hatchId = useId();
  const rows = timeline.bins;
  const ignored = rows.filter(({ start }) => isIgnored(timeline, start, cutoff));
  const preferred = window ? rows.filter(({ start }) => isPreferred(timeline, start, window)) : [];
  // Three tiers, so preferring recent content shows in the bars themselves and not only in the shading behind them
  const barOpacity = (start: string) => {
    if (isIgnored(timeline, start, cutoff)) return 0.15;
    return window && !isPreferred(timeline, start, window) ? 0.45 : 1;
  };
  const usedFrom = ignored.length;
  const preferredFrom = preferred.length > 0 ? rows.length - preferred.length : undefined;
  // Two marks a few bars apart lean away from each other, so they share the row without overlapping
  const close = preferredFrom !== undefined && usedFrom > 0 && (preferredFrom - usedFrom) / rows.length < MARK_CLEARANCE * 2;
  const anchor = (at: number, lean: Anchor): Anchor => (at / rows.length > 0.96 ? 'end' : lean);
  const marks: { key: string; at: number; label: string; anchor: Anchor }[] = [
    ...(usedFrom > 0 && cutoff !== null
      ? [{ key: 'used', at: usedFrom, label: durationText(intl, cutoff, 'narrow'), anchor: anchor(usedFrom, close ? 'end' : 'center') }]
      : []),
    ...(window && preferredFrom !== undefined && preferredFrom > usedFrom
      ? [{ key: 'preferred', at: preferredFrom, label: durationText(intl, window, 'narrow'), anchor: anchor(preferredFrom, close ? 'start' : 'center') }]
      : []),
  ];
  const { ticks, format } = axisTicks(rows);
  const tickText = (start: string) => intl.formatDate(start, { ...format, timeZone: 'UTC' });

  return (
    <figure className={styles.chart}>
      <FormattedMessage
        id="recentContent.chartTitle"
        defaultMessage="How your chatbot uses your documents, by when they were published"
        description="Title of a bar chart of how many of the hub’s documents were published each month, from the oldest to today, marked with which ones the chatbot prefers or ignores under the chosen settings"
        tagName="figcaption"
      />
      {control}
      <BarChart barCategoryGap="15%" data={rows} height={180} margin={{ ...CHART_VISUAL_CONSTANTS.MARGINS, top: 8 }} responsive width="100%">
        <CartesianGrid stroke="var(--border-color-chart)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="start" hide />
        <YAxis allowDecimals={false} axisLine={false} tick={CHART_VISUAL_CONSTANTS.AXIS_TICK} tickLine={false} width={AXIS_WIDTH} />
        {/* The same three areas as the slider above: hatched where nothing is used, then the available and preferred boxes */}
        <defs>
          <pattern height={8} id={hatchId} patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width={8}>
            <rect fill="var(--background-color-hatch)" height={8} width={4} />
          </pattern>
        </defs>
        {ignored.length > 0 && <ReferenceArea fill={`url(#${hatchId})`} fillOpacity={1} x1={ignored[0].start} x2={ignored[ignored.length - 1].start} />}
        <ReferenceArea
          fill="var(--color-purple-10)"
          fillOpacity={1}
          // Clipped rather than discarded: on some timelines the last bar's edge lands a hair past the plot
          ifOverflow="hidden"
          x1={rows[usedFrom]?.start ?? rows[rows.length - 1].start}
          x2={rows[rows.length - 1].start}
        />
        {preferred.length > 0 && (
          <ReferenceArea
            fill="var(--color-purple-40)"
            fillOpacity={0.5}
            ifOverflow="hidden"
            x1={preferred[0].start}
            x2={preferred[preferred.length - 1].start}
          />
        )}
        <Tooltip content={<MonthTooltip />} cursor={{ fill: 'var(--background-color-bg1)' }} wrapperStyle={{ zIndex: 10 }} />
        <Bar dataKey="documents" isAnimationActive={false} radius={[2, 2, 0, 0]}>
          {rows.map(({ start }) => <Cell key={start} fill="var(--color-purple-67)" fillOpacity={barOpacity(start)} />)}
        </Bar>
      </BarChart>

      {timeline.hasCitations && <CitedBand shares={rows.map(({ citedShare }) => citedShare)} />}
      {/* One row: the ages the handles are set to, at their bar edges, then the dates wherever they don't collide */}
      <div aria-hidden className={styles.axis} dir="ltr" style={PLOT_AREA}>
        {marks.map(mark => (
          <span
            key={mark.key}
            className={clsx(styles.axisMark, anchorClass[mark.anchor])}
            style={{ left: `${(mark.at / rows.length) * 100}%` }}
          >
            {mark.label}
          </span>
        ))}
        {ticks
          .map(start => ({ start, at: rows.findIndex(row => row.start === start) + 0.5 }))
          .filter(({ at }) => marks.every(mark => Math.abs(mark.at - at) / rows.length > MARK_CLEARANCE))
          .map(({ start, at }) => (
            <span key={start} className={styles.center} style={{ left: `${(at / rows.length) * 100}%` }}>
              {tickText(start)}
            </span>
          ))}
      </div>
      {/* A key for each layer, at either end so they read as two: the bars, and the band under them */}
      <div style={PLOT_AREA}>
        <Legend
          className={styles.legend}
          items={[
            {
              key: 'documents',
              color: 'var(--color-purple-67)',
              label: (
                <FormattedMessage
                  id="recentContent.legendDocuments"
                  defaultMessage="Documents published"
                  description="Key for the bars of a chart of content over time: how many documents were published each month"
                />
              ),
            },
            ...(timeline.hasCitations ? [{
              key: 'cited',
              label: (
                <>
                  <FormattedMessage
                    id="recentContent.legendCited"
                    defaultMessage="Cited in answers"
                    description="Key for the green band under a chart of content over time, followed by a Less–More shading swatch: how often answers cite documents from each month"
                  />
                  <span className={styles.bandKey}>
                    <FormattedMessage id="recentContent.bandLess" defaultMessage="Less" description="Low end of a shading key: answers cite this part of the content less often" tagName="span" />
                    <span className={styles.bandSwatch} />
                    <FormattedMessage id="recentContent.bandMore" defaultMessage="More" description="High end of a shading key: answers cite this part of the content more often" tagName="span" />
                  </span>
                </>
              ),
            }] : []),
          ]}
        />
      </div>
    </figure>
  );
};

export default ContentAgeChart;
