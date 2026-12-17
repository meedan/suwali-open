import clsx from 'clsx';
import { defineMessages, useIntl } from 'react-intl';

import Button from '@ui-components/input/Button';

import styles from './HintBox.module.css';
import Icon from './Icon';

const messages = defineMessages({
  close: {
    id: 'global.close',
    defaultMessage: 'Close',
    description: 'Reusable label for close dialog buttons or similar',
  },
});

type HintBoxProps = {
  className?: string;
  iconId?: string;
  type: 'info' | 'error' | 'success' | 'warning' | 'themeMode';
  title?: React.ReactNode;
  body?: React.ReactNode;
  actions?: React.ReactNode;
  noIcon?: boolean;
  size?: 'small' | 'large';
  onDismiss?: () => void;
};

const iconMap = {
  info: 'lightbulb',
  error: 'error',
  success: 'check_seal_filled',
  warning: 'error',
  themeMode: 'info',
};

const HintBox = ({
  className,
  iconId,
  type,
  title,
  body,
  actions,
  noIcon = false,
  size = 'small',
  onDismiss,
}: HintBoxProps) => {
  const intl = useIntl();

  return (
    <div className={clsx(
      className,
      styles.hintBoxWrapper,
      {
        [styles.info]: type === 'info',
        [styles.error]: type === 'error',
        [styles.success]: type === 'success',
        [styles.warning]: type === 'warning',
        [styles.theme]: type === 'themeMode',
        [styles.sizeSmall]: size === 'small',
        [styles.sizeLarge]: size === 'large',
      }
    )}>
      { !noIcon && <Icon id={iconId || iconMap[type]} className={styles.hintBoxIcon} aria-hidden /> }
      <div className={styles.hintBoxContent}>
        {title && (
          <div className={styles.hintBoxTitle}>
            {title}
          </div>
        )}
        {body && (
          <div className={styles.hintBoxBody}>
            {body}
          </div>
        )}
        {actions && (
          <div className={styles.hintBoxActions}>
            {actions}
          </div>
        )}
      </div>
      {onDismiss && (
        <Button
          aria-label={intl.formatMessage(messages.close)}
          iconLeft={<Icon id="x" aria-hidden />}
          size="small"
          themeMode
          onClick={onDismiss}
        />
      )}
    </div>
  );
};

export default HintBox;
