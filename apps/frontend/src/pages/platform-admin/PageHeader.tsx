import type { ReactNode } from 'react';

import { ButtonLink } from '@ui-components/input/Button';
import Icon from '@ui-components/layout/Icon';

import styles from './PageHeader.module.css';

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  upLink?: { to: string; label: string };
  leading?: ReactNode;
  actions?: ReactNode;
}

const PageHeader = ({ title, subtitle, upLink, leading, actions }: PageHeaderProps) => (
  <header className={styles.pageHeader}>
    {upLink && (
      <ButtonLink
        aria-label={upLink.label}
        iconLeft={<Icon id="arrow_left" className="icon-flip-rtl" aria-hidden />}
        size="large"
        themeMode
        variant="filled"
        to={upLink.to}
      />
    )}
    {leading}
    <hgroup>
      <h1>{title}</h1>
      {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
    </hgroup>
    {actions && <div className={styles.actions}>{actions}</div>}
  </header>
);

export default PageHeader;
