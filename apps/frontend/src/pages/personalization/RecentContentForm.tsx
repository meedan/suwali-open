import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import type { Hub, HubTuning, TuningSuggestions } from '@customTypes/hub';

import { updateHubTuning } from '@services/HubService';

import HintBox from '@ui-components/layout/HintBox';

import ContentAgeChart from './ContentAgeChart';
import { buildTimeline, type Cutoff, windowsFor } from './contentTimeline';
import personalizationStyles from './Personalization.module.css';
import PersonalizationFormFooter from './PersonalizationFormFooter';
import { personalizationFormMessages } from './personalizationFormMessages';
import { type Recency, recentContentState } from './recentContent';
import { TimelinePresets, TimelineSlider } from './RecentContentControls';
import styles from './RecentContentForm.module.css';
import { CutoffLabel, RecencyRecommendation } from './RecentContentText';
import TuningPreview from './TuningPreview';
import TuningSuggestionReasons, { type ReasonPart } from './TuningSuggestionReasons';
import { PartStatus } from './TuningText';

const messages = defineMessages({
  keepCurrent: {
    id: 'global.tuningKeepCurrent',
    defaultMessage: 'Keep current setting',
    description: 'Button label to keep a setting as it is instead of the option the hub’s data recommends',
  },
});

type RecentContentFormProps = {
  hub: Hub;
  // Missing only while the hub can't be edited; a failed load goes to the error boundary
  suggestions?: TuningSuggestions;
  onSuccess: () => void;
  onError: () => void;
};

// Two parts, each recommended on its own: how dates weigh in, with what counts as recent, and the oldest content used
// at all. While a change is recommended the form starts on it, and keeping the current settings saves them as the
// admin's choice. Saving sends only the parts that changed, so the other keeps its status.
const RecentContentForm = ({ hub, suggestions, onSuccess, onError }: RecentContentFormProps) => {
  const intl = useIntl();
  const state = recentContentState(hub, suggestions);
  const { current, recommended, windowDays, recommendedWindow, cutoff, recommendedCutoff } = state;
  const weightingOpen = state.weightingStatus === 'recommended';
  const cutoffOpen = state.cutoffStatus === 'recommended';
  // What counts as recent stays as saved when the data has no window to suggest
  const targetWindow = recommended === 'preferRecent' ? recommendedWindow ?? windowDays : windowDays;
  const targetCutoff = recommendedCutoff ?? cutoff;

  const [selected, setSelected] = useState<Recency>(weightingOpen && recommended ? recommended : current);
  const [selectedWindow, setSelectedWindow] = useState(weightingOpen ? targetWindow : windowDays);
  const [selectedCutoff, setSelectedCutoff] = useState<Cutoff>(cutoffOpen ? targetCutoff : cutoff);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const timeline = suggestions && buildTimeline(suggestions.documents_by_month);
  const weightingChanged = selected !== current;
  const windowChanged = selected === 'preferRecent' && selectedWindow !== windowDays;
  const cutoffChanged = selectedCutoff !== cutoff;
  const changed = weightingChanged || windowChanged || cutoffChanged;
  const hasRecommendation = Boolean(recommended) || recommendedCutoff !== undefined;
  const atRecommended = selected === (recommended ?? current)
    && (selected === 'equal' || selectedWindow === targetWindow)
    && selectedCutoff === targetCutoff;

  const selectRecommended = () => {
    setSelected(recommended ?? current);
    setSelectedWindow(targetWindow);
    setSelectedCutoff(targetCutoff);
  };

  const discard = () => {
    setSelected(current);
    setSelectedWindow(windowDays);
    setSelectedCutoff(cutoff);
  };

  const save = async (tuning: HubTuning) => {
    setIsSubmitting(true);
    try {
      await updateHubTuning(hub.id, tuning);
      onSuccess();
    } catch {
      onError();
    } finally {
      setIsSubmitting(false);
    }
  };

  // The API refuses a cut-off shorter than what counts as recent, even while recent content isn't preferred
  const withWindowWithinCutoff = (tuning: HubTuning): HubTuning => {
    const window = tuning.recency_window_days ?? hub.tuning?.recency_window_days;
    if (selectedCutoff !== null && typeof window === 'number' && window > selectedCutoff) return { ...tuning, recency_window_days: selectedCutoff };
    return tuning;
  };

  const saveSelected = () => {
    save(withWindowWithinCutoff({
      ...(weightingChanged && { recency_first: selected === 'preferRecent' }),
      ...(windowChanged && { recency_window_days: selectedWindow }),
      ...(cutoffChanged && { max_content_age_days: selectedCutoff }),
    }));
  };

  // The whole form as it stands, so the preview answers with it whatever has been saved
  const previewTuning = withWindowWithinCutoff({
    recency_first: selected === 'preferRecent',
    ...(selected === 'preferRecent' && { recency_window_days: selectedWindow }),
    max_content_age_days: selectedCutoff,
  });

  const keepCurrent = () => {
    discard();
    save({
      ...(weightingOpen && { recency_first: current === 'preferRecent' }),
      ...(cutoffOpen && { max_content_age_days: cutoff }),
    });
  };

  const parts: ReasonPart[] = [
    ...(recommended ? [{
      key: 'preferred',
      label: <RecencyRecommendation recency={recommended} window={targetWindow} />,
      status: <PartStatus status={state.weightingStatus} />,
      description: recommended === 'preferRecent' ? (
        timeline ? (
          <FormattedMessage
            id="recentContent.partPreferDetailTimeline"
            defaultMessage="Your chatbot searches these documents first, and older ones when nothing recent answers a question. On the timeline, they’re in the “Preferred” box."
            description="Under a heading recommending to prefer content from a recent period: what it does to answers, and where it shows on the timeline slider above. “Preferred” is the label of the slider’s inner box; use the same translation as that label"
          />
        ) : (
          <FormattedMessage
            id="recentContent.partPreferDetail"
            defaultMessage="Your chatbot searches these documents first, and older ones when nothing recent answers a question."
            description="Under a heading recommending to prefer content from a recent period: what it does to answers"
          />
        )
      ) : (
        <FormattedMessage
          id="recentContent.partEqualDetail"
          defaultMessage="Your chatbot doesn’t favor newer documents over older ones."
          description="Under a recommendation to weigh all content equally, whatever its publication date: what it does to answers"
        />
      ),
      reasons: state.weightingReasons,
    }] : []),
    // Nothing to recommend yet, only what it waits for
    ...(state.weightingStatus === 'waiting' ? [{ key: 'waiting', reasons: state.weightingReasons }] : []),
    ...(recommendedCutoff !== undefined ? [{
      key: 'used',
      label: <CutoffLabel cutoff={recommendedCutoff} />,
      status: <PartStatus status={state.cutoffStatus} />,
      description: (
        <FormattedMessage
          id="recentContent.partCutoffDetail"
          defaultMessage="Your chatbot never uses older documents, however well they fit a question. On the timeline, they fall outside the “Available to your chatbot” box. Documents without a publication date are always used."
          description="Under a recommendation to ignore content older than an age: what it does to answers, and where it shows on the timeline slider above. “Available to your chatbot” is the label of the slider’s outer box; use the same translation as that label"
        />
      ),
      reasons: state.cutoffReasons,
    }] : []),
  ];

  // Which settings are in use and recommended, for the handles and the presets under the chart
  const cutoffMarks = { current: cutoff, recommended: recommendedCutoff };
  const recencyMarks = { current, recommended, window: windowDays, recommendedWindow };

  return (
    <>
      <div className={personalizationStyles.personalizationFormWrapper}>
        {timeline ? (
          <>
            <ContentAgeChart
              control={(
                <TimelineSlider
                  content={timeline}
                  cutoff={selectedCutoff}
                  cutoffMarks={cutoffMarks}
                  recency={selected}
                  recencyMarks={recencyMarks}
                  window={selectedWindow}
                  windows={windowsFor(timeline)}
                  onCutoffChange={setSelectedCutoff}
                  onRecencyChange={(recency, window) => {
                    setSelected(recency);
                    setSelectedWindow(window);
                  }}
                />
              )}
              cutoff={selectedCutoff}
              timeline={timeline}
              window={selected === 'preferRecent' ? selectedWindow : undefined}
            />
            <div className={styles.presets}>
              <TimelinePresets
                content={timeline}
                cutoff={selectedCutoff}
                cutoffMarks={cutoffMarks}
                recency={selected}
                recencyMarks={recencyMarks}
                window={selectedWindow}
                onUseCurrent={discard}
                onUseRecommended={selectRecommended}
              />
            </div>
          </>
        ) : (
          <HintBox
            body={
              <FormattedMessage
                id="recentContent.noDatedDocuments"
                defaultMessage="None of your documents has a publication date yet, so these settings don’t change your chatbot’s answers. Documents without a publication date are always used."
                description="Note shown instead of the recent content settings when no document in the hub has a publication date"
              />
            }
            type="info"
            size="large"
          />
        )}

        {parts.length > 0 && (
          <TuningSuggestionReasons
            basis={suggestions}
            status={state.status}
            parts={parts}
            onUseRecommended={hasRecommendation && !atRecommended ? selectRecommended : undefined}
          />
        )}

        <PersonalizationFormFooter
          canSave={changed}
          isSubmitting={isSubmitting}
          saveLabel={intl.formatMessage(personalizationFormMessages.recentContentSave)}
          secondaryAction={weightingOpen || cutoffOpen ? { label: intl.formatMessage(messages.keepCurrent) } : 'discard'}
          showSecondary={weightingOpen || cutoffOpen || changed}
          onSave={saveSelected}
          onSecondary={weightingOpen || cutoffOpen ? keepCurrent : discard}
        />
      </div>
      <TuningPreview hubId={hub.id} tuning={previewTuning} />
    </>
  );
};

export default RecentContentForm;
