import clsx from 'clsx';
import { FormattedMessage, FormattedNumber, type IntlShape, useIntl } from 'react-intl';

import Slider from '@ui-components/input/Slider';
import { ToggleGroup, ToggleGroupItem } from '@ui-components/input/ToggleGroup';
import Icon from '@ui-components/layout/Icon';
import Tooltip from '@ui-components/layout/Tooltip';

import { PLOT_AREA } from './contentAgeLayout';
import { type ContentTimeline, type Cutoff, cutoffsFor, ignoredBins, monthsToDays, preferredStart } from './contentTimeline';
import { cutoffText, type Recency, recencyLabels, timelineMessages, windowText } from './recentContent';
import styles from './RecentContentControls.module.css';

// Which options are recommended and in use, which the presets below the chart move the handles to
type Marks<Value, Recommended = Value> = { current: Value; recommended?: Recommended };

const preferredText = (intl: IntlShape, window?: number) => (window ? windowText(intl, window) : intl.formatMessage(recencyLabels.equal));

const withRecommended = (intl: IntlShape, text: string, recommended: boolean) =>
  (recommended ? intl.formatMessage(timelineMessages.optionRecommended, { option: text }) : text);

// A point on the timeline, as how many bins lie before it, and what a handle there means
type Stop = { at: number; named: boolean } & (
  | { kind: 'cutoff'; cutoff: Cutoff }
  // No window means recent content is not preferred: the handle sits at today
  | { kind: 'window'; window?: number }
);
type Candidate = Stop extends infer S ? (S extends Stop ? Omit<S, 'at'> : never) : never;

const Share = ({ value }: { value: number }) => <FormattedNumber maximumFractionDigits={1} style="percent" value={value} />;

const RangeStats = ({ documents, share }: { documents: number; share: number }) => (
  <span className={styles.rangeStats}>
    <FormattedMessage
      id="recentContent.documentsCount"
      defaultMessage="{count, plural, one {# document} other {# documents}}"
      description="In a chart of content over time, how many documents were published in a period. Example: 42 documents"
      values={{ count: documents }}
    />
    <FormattedMessage
      id="recentContent.citedShare"
      defaultMessage="{share} of what answers cite"
      description="In a chart of content over time, the share of documents cited by recent answers that were published in a period. Example: 12% of what answers cite"
      values={{ share: <Share key="share" value={share} /> }}
    />
  </span>
);

// A range's short label over the bar: its name and share of what answers cite, with the detail in a tooltip
const RangeLabel = ({ name, value, details, className, style }: {
  name: React.ReactNode;
  // How far back the range reaches, as it stays the same while what is in it rolls on
  value?: React.ReactNode;
  details: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) => (
  <Tooltip content={<div className={styles.rangeDetails}>{details}</div>}>
    {/* A bare button so keyboard users can reach the tooltip; our Button's padding and fill would weigh down the label */}
    <button className={className} style={style} type="button">
      <strong>{name}</strong>
      {value}
    </button>
  </Tooltip>
);

// A box narrower than this share of the timeline has its label beside it rather than inside
const LABEL_INSIDE = 0.25;

type TimelineSliderProps = {
  content: ContentTimeline;
  cutoff: Cutoff;
  cutoffMarks: Marks<Cutoff, number>;
  recency: Recency;
  window: number;
  recencyMarks: Marks<Recency> & { window: number; recommendedWindow?: number };
  windows: number[];
  onCutoffChange: (cutoff: Cutoff) => void;
  onRecencyChange: (recency: Recency, window: number) => void;
};

type Positions = Pick<TimelineSliderProps, 'content' | 'cutoff' | 'cutoffMarks' | 'recency' | 'window' | 'recencyMarks'>;

// Where the handles are, and where each preset puts them; a part with no recommendation keeps its saved setting
const handlePositions = ({ content, cutoff, cutoffMarks, recency, window, recencyMarks }: Positions) => {
  // A window reaching back past what is available prefers all of it
  const rightOf = (from: number, value: Recency, option?: number) =>
    (value === 'preferRecent' && option ? Math.max(from, preferredStart(content, option)) : from);
  const left = ignoredBins(content, cutoff);
  const right = rightOf(left, recency, window);
  const currentLeft = ignoredBins(content, cutoffMarks.current);
  const currentRight = rightOf(currentLeft, recencyMarks.current, recencyMarks.window);
  const recommendedLeft = cutoffMarks.recommended !== undefined ? ignoredBins(content, cutoffMarks.recommended) : currentLeft;
  const recommendedRight = recencyMarks.recommended
    ? rightOf(recommendedLeft, recencyMarks.recommended, recencyMarks.recommendedWindow)
    : rightOf(recommendedLeft, recencyMarks.current, recencyMarks.window);
  const hasRecommendation = cutoffMarks.recommended !== undefined || Boolean(recencyMarks.recommended);
  const offersRecommended = hasRecommendation && !(recommendedLeft === currentLeft && recommendedRight === currentRight);
  const preset = left === currentLeft && right === currentRight ? 'current'
    : offersRecommended && left === recommendedLeft && right === recommendedRight ? 'recommended' : 'custom';
  return { left, right, recommendedLeft, recommendedRight, hasRecommendation, offersRecommended, preset };
};

// Both parts of recent content on the chart's own timeline, as a box inside a box that both end at today: what is
// available to the chatbot, set from the top handle, and inside it what it prefers, from the bottom one. A preferred box
// that fills the available one prefers nothing over anything else, so it means all content equally. The handles move a
// bar at a time, and the named ages are ticks to aim for.
export const TimelineSlider = ({
  content,
  cutoff,
  cutoffMarks,
  recency,
  window,
  recencyMarks,
  windows,
  onCutoffChange,
  onRecencyChange,
}: TimelineSliderProps) => {
  const intl = useIntl();
  const { bins } = content;
  const count = bins.length;
  const startOf = (option: number) => preferredStart(content, option);
  // Every age a month apart
  const ages = Array.from({ length: count }, (_, index) => monthsToDays(index + 1));

  // One stop per position; the named, chosen and marked ones come first, so a saved 365 days keeps its bar over 12 months
  const positions = (candidates: Candidate[], at: (candidate: Candidate) => number) => {
    const stops: Stop[] = [];
    candidates.forEach(candidate => {
      const position = at(candidate);
      if (!stops.some(stop => stop.at === position)) stops.push({ ...candidate, at: position } as Stop);
    });
    return stops.sort((a, b) => a.at - b.at);
  };

  const namedCutoffs = [cutoff, cutoffMarks.recommended, cutoffMarks.current, ...cutoffsFor(content)]
    .filter((option): option is Cutoff => option !== undefined);
  const namedWindows = [window, recencyMarks.recommendedWindow, recencyMarks.window, ...windows]
    .filter((option): option is number => Boolean(option));
  // Something is always available, so the top handle stops a bar short of today
  const cutoffStops = positions([
    ...namedCutoffs.map(option => ({ kind: 'cutoff' as const, cutoff: option, named: true })),
    ...ages.map(age => ({ kind: 'cutoff' as const, cutoff: age, named: false })),
  ], candidate => (candidate.kind === 'cutoff' ? ignoredBins(content, candidate.cutoff) : 0))
    .filter(stop => stop.at < count);
  const windowStops = positions([
    ...namedWindows.map(option => ({ kind: 'window' as const, window: option, named: true })),
    ...ages.map(age => ({ kind: 'window' as const, window: age, named: false })),
  ], candidate => (candidate.kind === 'window' && candidate.window ? startOf(candidate.window) : count));

  const { left, right, recommendedLeft, recommendedRight } = handlePositions({ content, cutoff, cutoffMarks, recency, window, recencyMarks });
  // The preferred box stays inside the available one; at its edge it means all content equally
  const rightStops: Stop[] = [
    { kind: 'window', named: true, at: left },
    ...windowStops.filter(stop => stop.at > left && stop.at < count),
  ];

  const choose = (stop: Stop) => {
    if (stop.kind === 'cutoff') {
      onCutoffChange(stop.cutoff);
      // The available box pushes the preferred one along rather than cross it
      if (recency === 'preferRecent' && stop.at >= right) onRecencyChange('equal', window);
    } else {
      onRecencyChange(stop.window ? 'preferRecent' : 'equal', stop.window ?? window);
    }
  };

  // Arrows move a bar; page keys jump to the next named age; Home and End go as far as the handle can
  const keyDown = (stops: Stop[], at: number) => (event: React.KeyboardEvent) => {
    const index = stops.findIndex(stop => stop.at === at);
    const toNamed = (step: number) => {
      for (let next = index + step; next >= 0 && next < stops.length; next += step) {
        if (stops[next].named) return next;
      }
      return step < 0 ? 0 : stops.length - 1;
    };
    const moves: Record<string, () => number> = {
      ArrowLeft: () => index - 1,
      ArrowDown: () => index - 1,
      ArrowRight: () => index + 1,
      ArrowUp: () => index + 1,
      PageDown: () => toNamed(-1),
      PageUp: () => toNamed(1),
      Home: () => 0,
      End: () => stops.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    event.stopPropagation();
    choose(stops[Math.min(stops.length - 1, Math.max(0, moves[event.key]()))]);
  };

  const nearest = (stops: Stop[], at: number) =>
    stops.reduce((best, stop) => (Math.abs(stop.at - at) < Math.abs(best.at - at) ? stop : best));

  const preferredWindow = recency === 'preferRecent' && right > left ? window : undefined;
  const cutoffIsRecommended = cutoffMarks.recommended !== undefined && recommendedLeft === left;
  const windowIsRecommended = Boolean(recencyMarks.recommended) && recommendedRight === right;
  const cutoffValue = cutoffText(intl, cutoff);

  const sum = (from: number, to: number, key: 'documents' | 'citedShare') => bins.slice(from, to).reduce((total, bin) => total + bin[key], 0);
  const percent = (at: number) => `${(at / count) * 100}%`;
  // Inside its box when there is room, otherwise just before the box's handle
  const labelAt = (at: number) => ((count - at) / count >= LABEL_INSIDE
    ? { className: styles.boxLabelInside, style: { left: percent(at) } }
    : { className: styles.boxLabelBefore, style: { left: percent(at) } });
  const availableLabel = labelAt(left);
  const preferredLabel = labelAt(right);
  // Clear of the available label, which sits before its handle when the box is narrow
  const showNotUsed = left / count >= (availableLabel.className === styles.boxLabelBefore ? 0.5 : 0.15);

  return (
    <div className={styles.timeline} style={PLOT_AREA}>
      {/* Always left to right, like the chart */}
      <div className={styles.boxes} dir="ltr">
        <span aria-hidden className={styles.notUsed} style={{ width: percent(left) }} />
        <span aria-hidden className={styles.availableBox} style={{ left: percent(left) }} />
        <span aria-hidden className={styles.preferredBox} style={{ left: percent(right) }} />

        <Slider
          className={styles.row}
          dir="ltr"
          label={intl.formatMessage(timelineMessages.cutoffLabel)}
          max={count}
          min={0}
          range={false}
          thumbClassName={styles.grip}
          trackClassName={styles.rowTrack}
          value={[left]}
          valueText={withRecommended(intl, cutoffValue, cutoffIsRecommended)}
          onKeyDown={keyDown(cutoffStops, left)}
          onValueChange={([next]) => choose(nearest(cutoffStops, next))}
        />
        <Slider
          className={styles.row}
          dir="ltr"
          label={intl.formatMessage(timelineMessages.windowLabel)}
          max={count}
          min={0}
          range={false}
          thumbClassName={styles.grip}
          trackClassName={styles.rowTrack}
          value={[right]}
          valueText={withRecommended(intl, preferredText(intl, preferredWindow), windowIsRecommended)}
          onKeyDown={keyDown(rightStops, right)}
          onValueChange={([next]) => choose(nearest(rightStops, next))}
        />

        {showNotUsed && (
          <RangeLabel
            className={clsx(styles.boxLabel, styles.notUsedLabel)}
            details={(
              <FormattedMessage
                id="recentContent.notUsedTooltip"
                defaultMessage="{count, plural, one {Not used: # older document, {share} of what answers cite} other {Not used: # older documents, {share} of what answers cite}}"
                description="Tooltip line on the range of content the chatbot uses: how many older documents it leaves out, and their share of what answers cite. Example: Not used: 1,929 older documents, 2.5% of what answers cite"
                tagName="p"
                values={{ count: sum(0, left, 'documents'), share: <Share key="share" value={sum(0, left, 'citedShare')} /> }}
              />
            )}
            name={<FormattedMessage id="recentContent.notUsedLabel" defaultMessage="Not used" description="Short label on the part of a timeline of content, older than what the chatbot uses, that it leaves out" />}
          />
        )}
        <RangeLabel
          className={clsx(styles.boxLabel, styles.availableLabel, availableLabel.className)}
          details={(
            <>
              <strong>{cutoffValue}</strong>
              <RangeStats documents={sum(left, count, 'documents')} share={sum(left, count, 'citedShare')} />
              <FormattedMessage
                id="recentContent.availableTooltip"
                defaultMessage="Your chatbot can answer from these documents, including the preferred ones. The box ends today, so documents leave it as they get older."
                description="Tooltip on the box of a timeline of content that the chatbot can use, which holds the box of content it prefers and always ends at the present day"
                tagName="p"
              />
            </>
          )}
          name={<FormattedMessage id="recentContent.availableLabel" defaultMessage="Available to your chatbot" description="Short label on the box of a timeline of content that the chatbot can use, followed by how far back it reaches, such as The last 2 years" />}
          value={cutoff !== null ? windowText(intl, cutoff) : intl.formatMessage(timelineMessages.allContent)}
          style={availableLabel.style}
        />
        <RangeLabel
          className={clsx(styles.boxLabel, styles.preferredLabel, preferredLabel.className)}
          details={preferredWindow ? (
            <>
              <RangeStats documents={sum(right, count, 'documents')} share={sum(right, count, 'citedShare')} />
              <FormattedMessage
                id="recentContent.preferredTooltip"
                defaultMessage="Your chatbot answers from these documents first. The box ends today, so documents leave it as they get older."
                description="Tooltip on the box of a timeline of content that the chatbot prefers as recent, which always ends at the present day"
                tagName="p"
              />
            </>
          ) : (
            <FormattedMessage
              id="recentContent.allPreferredTooltip"
              defaultMessage="Every document your chatbot can use counts the same, whatever its date. Drag this handle right to prefer recent content."
              description="Tooltip on a timeline of content when the box of preferred content fills the box of available content, so no document is favored by date. The timeline runs left to right in every language, so keep “right”"
              tagName="p"
            />
          )}
          name={preferredWindow ? (
            <FormattedMessage id="recentContent.preferredLabel" defaultMessage="Preferred" description="Short label on the box of a timeline of content that the chatbot uses first, followed by how far back it reaches, such as The last 3 months" />
          ) : (
            <FormattedMessage id="recentContent.allPreferredLabel" defaultMessage="All preferred equally" description="Label on a timeline of content when the box of preferred content fills the box of available content, so no document is favored by date" />
          )}
          value={preferredWindow && windowText(intl, preferredWindow)}
          style={preferredLabel.style}
        />
      </div>

    </div>
  );
};

// A disabled option says why in a tooltip; an enabled one has none
const WhyDisabled = ({ reason, children }: { reason?: React.ReactNode; children: React.ReactNode }) =>
  (reason ? <Tooltip content={reason} disabled>{children}</Tooltip> : children);

type TimelinePresetsProps = Positions & {
  // Move both handles to the saved settings, or to what the data recommends
  onUseCurrent: () => void;
  onUseRecommended: () => void;
};

// Shortcuts for the handles, below the chart: read once the timeline makes sense, to compare the current settings with
// the recommended ones. Custom chooses itself once a handle moves off both.
export const TimelinePresets = ({ onUseCurrent, onUseRecommended, ...positions }: TimelinePresetsProps) => {
  const intl = useIntl();
  const { hasRecommendation, offersRecommended, preset } = handlePositions(positions);

  return (
    <ToggleGroup
      aria-label={intl.formatMessage(timelineMessages.presetLabel)}
      size="small"
      type="single"
      value={preset}
      onValueChange={next => {
        if (next === 'current') onUseCurrent();
        if (next === 'recommended') onUseRecommended();
      }}
    >
      <ToggleGroupItem value="current">
        <FormattedMessage id="recentContent.presetCurrent" defaultMessage="Current" description="Option under a chart of the hub’s content, for its timeline slider, that moves both handles to the settings in use now" />
      </ToggleGroupItem>
      {/* Every option stays, so the switcher keeps its shape; one that can't apply says why */}
      <WhyDisabled
        reason={offersRecommended ? undefined : hasRecommendation ? (
          <FormattedMessage id="recentContent.recommendedIsCurrent" defaultMessage="Your current settings are the recommended ones." description="Tooltip on a disabled Recommended option for a timeline slider, when the settings in use are already what the hub’s data recommends" />
        ) : (
          <FormattedMessage id="recentContent.noRecommendation" defaultMessage="There isn’t enough data to recommend anything yet." description="Tooltip on a disabled Recommended option for a timeline slider, before the hub’s data supports any recommendation" />
        )}
      >
        <ToggleGroupItem disabled={!offersRecommended} iconLeft={<Icon aria-hidden id="lightbulb" />} value="recommended">
          <FormattedMessage id="recentContent.presetRecommended" defaultMessage="Recommended" description="Option under a chart of the hub’s content, for its timeline slider, that moves both handles to the settings the hub’s own data recommends" />
        </ToggleGroupItem>
      </WhyDisabled>
      <WhyDisabled
        reason={preset === 'custom' ? undefined : <FormattedMessage id="recentContent.customHint" defaultMessage="Drag a handle to set your own ranges." description="Tooltip on a disabled Custom option for a timeline slider, which is chosen on its own once a handle is moved" />}
      >
        <ToggleGroupItem disabled={preset !== 'custom'} value="custom">
          <FormattedMessage id="global.custom" defaultMessage="Custom" description="Generic label for custom option in a selection input or choice" />
        </ToggleGroupItem>
      </WhyDisabled>
    </ToggleGroup>
  );
};
