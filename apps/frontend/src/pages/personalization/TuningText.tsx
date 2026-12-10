import clsx from 'clsx';
import { FormattedMessage } from 'react-intl';

import Icon from '@ui-components/layout/Icon';

import type { TuningStatus } from './tuning';
import styles from './TuningText.module.css';

// Marks the option the hub's data recommends: a lightbulb while it differs from the setting, a check once they match
export const RecommendedBadge = ({ matches }: { matches: boolean }) => (
  <span className={clsx(styles.badge, matches ? styles.matchesBadge : styles.recommendedBadge)}>
    <Icon aria-hidden id={matches ? 'check_circle_filled' : 'lightbulb'} />
    <FormattedMessage
      id="global.recommended"
      defaultMessage="Recommended"
      description="Badge on the option of a setting that the hub’s own data recommends"
    />
  </span>
);

// Beside a recommendation in its reasons: green once it is in use
export const PartStatus = ({ status }: { status: TuningStatus }) =>
  (status === 'insufficient' || status === 'waiting' ? null : <RecommendedBadge matches={status === 'matches'} />);

type TuningStatusLabelProps = {
  status: TuningStatus;
  // What is recommended, shown while the setting differs from it
  recommendedValue: React.ReactNode;
};

// Where a tuning setting stands against its recommendation, for the sidebar and the overview
export const TuningStatusLabel = ({ status, recommendedValue }: TuningStatusLabelProps) => {
  switch (status) {
    case 'matches':
      return (
        <span className={styles.matches}>
          <Icon aria-hidden id="check_circle_filled" />
          <FormattedMessage
            id="global.tuningStatusMatches"
            defaultMessage="Matches your data"
            description="Status of a setting whose option is the one the hub’s data recommends"
          />
        </span>
      );
    case 'waiting':
      return (
        <span className={styles.status}>
          <Icon aria-hidden id="countdown_pie" />
          <FormattedMessage
            id="global.tuningStatusInsufficient"
            defaultMessage="Not enough data yet"
            description="Status of a setting while there is too little of the hub’s data to confirm or change it"
          />
        </span>
      );
    case 'recommended':
      return (
        <span className={styles.recommended}>
          <Icon aria-hidden id="lightbulb" />
          <FormattedMessage
            id="global.tuningStatusRecommended"
            defaultMessage="Recommended: {value}"
            description="Status of a setting when the hub’s data recommends another option, as a label and the option. Example: Recommended: Prefer recent content"
            values={{ value: recommendedValue }}
          />
        </span>
      );
    case 'overridden':
      return (
        <span className={styles.status}>
          <Icon aria-hidden id="user" />
          <FormattedMessage
            id="global.tuningStatusOverridden"
            defaultMessage="Set by you"
            description="Status of a setting where an admin chose an option other than the one the hub’s data recommends"
          />
        </span>
      );
    default:
      return null;
  }
};
