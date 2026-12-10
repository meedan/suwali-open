import type { ReactNode } from 'react';
import { FormattedDate } from 'react-intl';

import { datetimeFormatOptions } from '@helpers/platform-admin';

import styles from './MilestoneProgress.module.css';
import StatusValue from './StatusValue';

export type MilestoneStep = {
  key: string;
  label: ReactNode;
  at: string | null;
};

// Whole calendar days (UTC), not a rounded continuous duration — otherwise a milestone reached 12
// hours later on the same UTC day would round up to "1 day after" instead of "Same day".
const calendarDaysBetween = (from: string, to: string): number => {
  const start = new Date(from);
  const end = new Date(to);
  const startUtcDate = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endUtcDate = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.max(0, Math.round((endUtcDate - startUtcDate) / (1000 * 60 * 60 * 24)));
};

interface MilestoneProgressProps {
  // The first step is the starting point the others are counted from
  milestones: MilestoneStep[];
  notYetLabel: ReactNode;
  elapsedLabel: (days: number) => ReactNode;
}

const MilestoneProgress = ({ milestones, notYetLabel, elapsedLabel }: MilestoneProgressProps) => {
  const startAt = milestones[0]?.at;

  return (
    <div className={styles.milestoneProgress}>
      <ul>
        {milestones.map((milestone, index) => {
          const reached = milestone.at !== null;

          return (
            <li key={milestone.key}>
              <StatusValue status={reached ? 'green' : 'yellow'}>
                <div className={styles.milestoneLabel}>
                  <strong>{milestone.label}</strong>
                  <span className={styles.milestoneDate}>
                    {!reached
                      ? notYetLabel
                      : index > 0 && startAt ? elapsedLabel(calendarDaysBetween(startAt, milestone.at!)) : null}
                  </span>
                  {reached && (
                    <time dateTime={milestone.at!}>
                      <FormattedDate value={milestone.at!} {...datetimeFormatOptions} />
                    </time>
                  )}
                </div>
              </StatusValue>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default MilestoneProgress;
