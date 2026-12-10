import Avatar from '@ui-components/layout/Avatar';

import styles from './TeamList.module.css';

type TeamListItemProps = {
  // Without a name, the email address stands in for it
  name: string;
  email: string;
  picture?: string | null;
  // Shown under the name, one detail per line
  details: React.ReactNode;
  actions?: React.ReactNode;
};

// One row of the Team lists, so members, join requests and invitations all read the same way
const TeamListItem = ({ name, email, picture, details, actions }: TeamListItemProps) => (
  <li className={styles.item}>
    <Avatar
      className={styles.avatar}
      size="medium"
      stroke
      name={name}
      email={email}
      picture={picture}
    />
    <div className={styles.details}>
      <span className={styles.name}>{name.trim() || email}</span>
      {details}
    </div>
    {actions && <div className={styles.actions}>{actions}</div>}
  </li>
);

export default TeamListItem;
