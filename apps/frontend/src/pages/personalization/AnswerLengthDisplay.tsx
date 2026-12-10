import clsx from 'clsx';
import { FormattedMessage } from 'react-intl';

import type { Hub } from '@customTypes/hub';

import Icon from '@ui-components/layout/Icon';

import { answerLengthDescriptions, answerLengthLabels, answerLengthState } from './answerLength';
import styles from './Personalization.module.css';

const AnswerLengthDisplay = ({ hub }: { hub?: Hub | null }) => {
  const { current } = answerLengthState(hub);

  return (
    <div className={styles.personalizationCard}>
      <div className={clsx(styles.listPersonalizationItem, styles.listPersonalizationReadOnlyItem)}>
        <div className={styles.personalizationIconWrapper}>
          <Icon aria-hidden id="text_align_left" />
        </div>
        <div className={styles.listPersonalizationContentWrapper}>
          <FormattedMessage {...answerLengthLabels[current]} tagName="h3" />
          <FormattedMessage {...answerLengthDescriptions[current]} tagName="p" />
        </div>
      </div>
    </div>
  );
};

export default AnswerLengthDisplay;
