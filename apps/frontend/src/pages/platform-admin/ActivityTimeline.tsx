import type { ReactNode } from 'react';
import { FormattedDate, FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { datetimeFormatOptions } from '@helpers/platform-admin';

import type { AdminActivityEvent } from '@services/AdminService';

import EmptyState from '@ui-components/layout/EmptyState';
import Icon from '@ui-components/layout/Icon';
import { TableSkeleton } from '@ui-components/layout/LoadingIndicator';

import styles from './ActivityTimeline.module.css';
import adminStyles from './PlatformAdmin.module.css';

interface ActivityTimelineProps<Event extends AdminActivityEvent<string>> {
  events: Event[];
  eventLabel: (event: Event) => ReactNode;
  emptyMessage: ReactNode;
  renderDetail?: (event: Event) => ReactNode;
  renderHub?: (event: Event) => ReactNode;
  pending?: boolean;
  onOpen?: () => void;
}

// Collapsed by default so a caller can wait for the first open before fetching the audit log.
const ActivityTimeline = <Event extends AdminActivityEvent<string>>({
  events,
  eventLabel,
  emptyMessage,
  renderDetail = (event) => event.detail ?? '—',
  renderHub,
  pending = false,
  onOpen,
}: ActivityTimelineProps<Event>) => (
  <section>
    <details
      className={styles.activityTimeline}
      onToggle={(event) => { if (event.currentTarget.open) onOpen?.(); }}
    >
      <summary>
        <Icon id="chevron_right" className="icon-flip-rtl" aria-hidden />
        <FormattedMessage
          id="admin.hubDetailActivityTitle"
          defaultMessage="Activity timeline"
          description="Title for the activity-timeline section on the platform-admin hub and user detail pages"
          tagName="h2"
        />
      </summary>
      {pending ? (
        <TableSkeleton rows={5} />
      ) : events.length === 0 ? (
        <EmptyState layout="list" message={emptyMessage} />
      ) : (
        <div className={adminStyles.tableWrapper}>
          <table>
            <thead>
              <tr>
                <th className={adminStyles.dateColumn}>
                  <FormattedMessage
                    id="global.date"
                    defaultMessage="Date"
                    description="Generic label or title for a date value"
                  />
                </th>
                <FormattedMessage
                  id="admin.hubDetailActivityColumnEvent"
                  defaultMessage="Event"
                  description="Column header for the event type in the platform-admin activity timeline"
                  tagName="th"
                />
                {renderHub && (
                  <FormattedMessage
                    id="global.hub"
                    defaultMessage="Hub"
                    description="Reusable label or title for the word hub that describes an organization’s workspace"
                    tagName="th"
                  />
                )}
                <FormattedMessage
                  id="admin.hubDetailActivityColumnDetail"
                  defaultMessage="Detail"
                  description="Column header for the event detail in the platform-admin activity timeline"
                  tagName="th"
                />
                <FormattedMessage
                  id="admin.hubDetailActivityColumnActor"
                  defaultMessage="Actor"
                  description="Column header for who made the change in the platform-admin activity timeline"
                  tagName="th"
                />
              </tr>
            </thead>
            <tbody>
              {events.map((event, i) => (
                <tr key={`${event.type}-${event.at}-${i}`}>
                  <td className={adminStyles.dateColumn}>
                    <FormattedDate value={event.at} {...datetimeFormatOptions} />
                  </td>
                  <td>{eventLabel(event)}</td>
                  {renderHub && <td>{renderHub(event)}</td>}
                  <td>{renderDetail(event)}</td>
                  <td>
                    {event.actor_id
                      ? <Link to={`/platform-admin/users/${event.actor_id}`}>{event.actor_email}</Link>
                      : event.actor_email ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  </section>
);

export default ActivityTimeline;
