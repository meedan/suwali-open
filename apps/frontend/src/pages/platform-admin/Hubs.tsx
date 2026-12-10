import { useState } from 'react';
import { FormattedMessage } from 'react-intl';
import { useQuery } from '@tanstack/react-query';

import { fetchAdminHubs } from '@services/AdminService';

import usePageTitle from '@hooks/usePageTitle';

import Button from '@ui-components/input/Button';

import { Can } from '@components/Can';

import CreateHubModal from './CreateHubModal';
import styles from './Dashboard.module.css';
import HubsSection from './HubsSection';
import PageHeader from './PageHeader';
import useAdminExport from './useAdminExport';

const Hubs = () => {
  const { exportingPath, error, handleExport } = useAdminExport();
  const [creatingHub, setCreatingHub] = useState(false);

  usePageTitle(
    <FormattedMessage
      id="global.activeHubs"
      defaultMessage="Active hubs"
      description="Reusable name of the platform-admin page listing hubs that haven’t been deleted, used as its title and in links to it"
    />
  );

  const { data: hubs } = useQuery({
    queryKey: ['/admin/hubs'],
    queryFn: fetchAdminHubs,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <main className={styles.adminDashboardContainer}>
      <PageHeader
        title={(
          <FormattedMessage
            id="admin.activeHubsTitle"
            defaultMessage="Active hubs ({count})"
            description="Title of the platform-admin page listing hubs that haven’t been deleted, with the number of hubs"
            values={{ count: hubs?.length ?? 0 }}
          />
        )}
        actions={(
          <>
            <Can action="IS_WRITE_ADMIN">
              <Button
                label={<FormattedMessage id="admin.createHub" defaultMessage="Create hub" description="Button label for the action of creating a new hub. In English, “create” is a verb and “hub” its object; it is not a noun phrase such as “hub creation”." />}
                onClick={() => setCreatingHub(true)}
                size="small"
              />
              <CreateHubModal open={creatingHub} onOpenChange={setCreatingHub} />
            </Can>
            <Button
              label={exportingPath === '/admin/export/hubs'
                ? <FormattedMessage id="admin.exportingLabel" defaultMessage="Exporting…" description="Label for an export button while export is in progress" />
                : <FormattedMessage id="admin.exportHubsLabel" defaultMessage="Export hubs" description="Label for the button that exports hubs data" />
              }
              onClick={() => handleExport('/admin/export/hubs', 'suwali-hubs-export')}
              disabled={exportingPath !== null}
              size="small"
            />
          </>
        )}
      />
      {error && <p className={styles.error}>{error}</p>}
      <HubsSection hubs={hubs} />
    </main>
  );
};

export default Hubs;
