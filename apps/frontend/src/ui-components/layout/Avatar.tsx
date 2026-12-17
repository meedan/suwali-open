import clsx from 'clsx';
import { Avatar as RadixAvatar } from 'radix-ui';

import { getUserFallback } from '@helpers/user';

import styles from './Avatar.module.css';
import Icon from './Icon';

type AvatarProps = {
  /** People are circles; hubs are rounded squares */
  kind?: 'person' | 'hub';
  size?: 'xsmall' | 'small' | 'medium' | 'large' | 'xlarge';
  /** Outlines the avatar, for surfaces the same color as its background */
  stroke?: boolean;
  picture?: string | null;
  name?: string;
  /** A person's initial falls back to their email address when they have no name */
  email?: string;
  className?: string;
  /** Drops the native name tooltip, for when the name is already shown or in a tooltip */
  hideTitle?: boolean;
};

const fallbackFor = (kind: AvatarProps['kind'], name?: string, email?: string) => {
  if (kind === 'hub') return [...(name?.trim() ?? '')][0]?.toUpperCase();
  return getUserFallback(name, email)?.toUpperCase();
};

const Avatar = ({
  kind = 'person',
  size = 'small',
  stroke = false,
  picture,
  name,
  email,
  className,
  hideTitle = false,
}: AvatarProps) => (
  <RadixAvatar.Root
    className={clsx(
      styles.avatar,
      {
        [styles.person]: kind === 'person',
        [styles.hub]: kind === 'hub',
        [styles.xsmall]: size === 'xsmall',
        [styles.small]: size === 'small',
        [styles.medium]: size === 'medium',
        [styles.large]: size === 'large',
        [styles.xlarge]: size === 'xlarge',
        [styles.stroke]: stroke,
      },
      className,
    )}
    title={hideTitle ? undefined : name}
  >
    <RadixAvatar.Image src={picture ?? undefined} alt={name} />
    <RadixAvatar.Fallback className={styles.fallback}>
      {fallbackFor(kind, name, email) || (
        <Icon id={kind === 'hub' ? 'organization' : 'user'} className={styles.placeholder} aria-hidden />
      )}
    </RadixAvatar.Fallback>
  </RadixAvatar.Root>
);

export default Avatar;
