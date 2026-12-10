import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { getStatusIcon } from '@helpers/platform-admin';

import Icon from '@ui-components/layout/Icon';

import styles from './NeedsAttention.module.css';

export type AttentionSignalItem = {
  key: string | number;
  content: ReactNode;
};

export type AttentionSignalProps = {
  severity: 'pink' | 'yellow';
  label: ReactNode;
  items: AttentionSignalItem[];
  // The page with the full list, named by its own title
  link?: { to: string; label: ReactNode };
};

const severityClass: Record<AttentionSignalProps['severity'], string> = { pink: styles.pink, yellow: styles.yellow };

const AttentionSignal = ({ severity, label, items, link }: AttentionSignalProps) => items.length === 0 ? (
  // Still listed when clear, so it's visible what was checked
  <li className={clsx(styles.signal, styles.clear)}>
    <div className={styles.clearRow}>
      <Icon id={getStatusIcon('green')} className={styles.statusIcon} aria-hidden />
      <h3>{label}</h3>
    </div>
  </li>
) : (
  <li className={clsx(styles.signal, severityClass[severity])}>
    <details>
      <summary>
        <Icon id="chevron_right" className={clsx(styles.chevron, 'icon-flip-rtl')} aria-hidden />
        <Icon id={getStatusIcon(severity)} className={styles.statusIcon} aria-hidden />
        <h3>{label}</h3>
      </summary>
      <ul className={styles.signalItems}>
        {items.map(item => <li key={item.key}>{item.content}</li>)}
      </ul>
      {link && <Link className={styles.fullListLink} to={link.to}>{link.label}</Link>}
    </details>
  </li>
);

export default AttentionSignal;
